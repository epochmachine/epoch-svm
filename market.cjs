const { DatabaseSync } = require("node:sqlite");
const {
  PublicKey,
  Transaction,
  SystemProgram,
  TransactionInstruction,
} = require("solana-legacy");
const bs58 = require("bs58").default;
const crypto = require("node:crypto");
module.exports = function ledger(state) {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, created INTEGER, state TEXT, terms TEXT, digest TEXT, signature TEXT UNIQUE, wire TEXT, expiry INTEGER);
CREATE TABLE IF NOT EXISTS work(id TEXT, part INTEGER, wallet TEXT, rate INTEGER, hash TEXT, PRIMARY KEY(id,part));
UPDATE orders SET state='interrupted' WHERE state='running'`);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function check(test, message) {
    if (!test) throw Error(message);
  }
  function valid(wallet) {
    try {
      const k = new PublicKey(wallet);
      return k.toBase58() === wallet && PublicKey.isOnCurve(k.toBytes());
    } catch {
      return false;
    }
  }
  function offer(d) {
    if (!d.paid) return {};
    check(
      valid(d.wallet) &&
        Number.isInteger(d.rate) &&
        d.rate >= 1 &&
        d.rate <= 10000000,
      "Enter a valid Solana wallet and 1 to 10,000,000 lamports per task.",
    );
    return { wallet: d.wallet, rate: d.rate, offer: crypto.randomUUID() };
  }
  function start(j, d, peers) {
    check(
      Array.isArray(d.offers) &&
        d.offers.length >= 1 &&
        d.offers.length <= 4 &&
        new Set(d.offers).size === d.offers.length,
      "Select one to four workers.",
    );
    const selected = d.offers.map((k) =>
      [...peers.values()].find((p) => p.offer && p.offer === k),
    );
    check(selected.every(Boolean), "Worker went offline. Refresh offers.");
    const cap = Math.max(...selected.map((p) => p.rate)) * j.parts.length;
    check(d.cap === cap, "Budget changed. Review offers.");
    const terms = {
      seed: j.seed,
      start: j.start,
      count: j.count,
      cap,
      offers: selected.map(({ wallet, rate, offer, name }) => ({
        wallet,
        rate,
        offer,
        name,
      })),
    };
    run(
      "INSERT INTO orders(id,created,state,terms) VALUES(?,?,'running',?)",
      j.id,
      j.started,
      JSON.stringify(terms),
    );
    j.offers = d.offers;
  }
  function credit(j, p, s, values) {
    const hash = crypto
      .createHash("sha256")
      .update(JSON.stringify(values))
      .digest("hex");
    run(
      "INSERT INTO work VALUES(?,?,?,?,?)",
      j.id,
      s.start,
      p.wallet,
      p.rate,
      hash,
    );
  }
  function finish(j) {
    if (j?.offers)
      run(
        "UPDATE orders SET state=?,digest=? WHERE id=? AND state='running'",
        j.finished ? "complete" : "cancelled",
        j.digest || null,
        j.id,
      );
  }
  function summary(id) {
    const o = one(
      "SELECT id,created,state,terms,digest,signature FROM orders WHERE id=?",
      id,
    );
    check(o, "Unknown order");
    o.terms = JSON.parse(o.terms);
    o.shares = all(
      "SELECT wallet,count(*) tasks,sum(rate) amount FROM work WHERE id=? GROUP BY wallet ORDER BY wallet",
      id,
    );
    o.total = o.shares.reduce((s, x) => s + x.amount, 0);
    return o;
  }
  function history() {
    const orders = all(
      "SELECT id FROM orders ORDER BY state='paid', created DESC",
    ).map((o) => summary(o.id));
    return { orders };
  }
  function earnings(wallet) {
    return all(
      "SELECT w.id, sum(rate) amount,count(*) tasks,state,signature FROM work w JOIN orders o ON o.id=w.id WHERE wallet=? GROUP BY w.id ORDER BY created DESC",
      wallet,
    );
  }
  const rpc = async (method, params = []) => {
    const r = await fetch(require("./rpc.cjs")(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(10000),
    });
    const x = await r.json();
    check(
      r.ok && !x.error,
      "Mainnet RPC unavailable or transaction rejected. Check payment status.",
    );
    return x.result;
  };
  function build(o, payer, blockhash) {
    check(
      valid(payer) && !o.shares.some((s) => s.wallet === payer),
      "Choose a buyer wallet different from the providers.",
    );
    check(
      o.total > 0 &&
        o.total <= o.terms.cap &&
        ["complete", "cancelled", "interrupted", "failed"].includes(o.state),
      "No outstanding payable balance.",
    );
    const tx = new Transaction({
      feePayer: new PublicKey(payer),
      recentBlockhash: blockhash,
    });
    for (const { wallet, amount } of o.shares)
      tx.add(
        SystemProgram.transfer({
          fromPubkey: tx.feePayer,
          toPubkey: new PublicKey(wallet),
          lamports: amount,
        }),
      );
    tx.add(
      new TransactionInstruction({
        programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
        keys: [],
        data: Buffer.from(
          "Epoch Machine / " + o.id + " / " + (o.digest || o.state),
        ),
      }),
    );
    return tx;
  }
  const quotes = new Map(state.quotes);
  for (const o of state.orders || [])
    run("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)", ...o);
  for (const w of state.work || [])
    run("INSERT INTO work VALUES(?,?,?,?,?)", ...w);
  function snapshot() {
    const rows = (t) =>
      all("SELECT * FROM " + t).map((row) => Object.values(row));
    return { orders: rows("orders"), work: rows("work"), quotes: [...quotes] };
  }
  async function prepare(d) {
    const o = summary(d.id);
    check(
      (await rpc("getGenesisHash")) ===
        "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
      "Wrong cluster.",
    );
    const { blockhash, lastValidBlockHeight } = (
      await rpc("getLatestBlockhash", [{ commitment: "confirmed" }])
    ).value;
    const tx = build(o, d.payer, blockhash);
    const message = tx.serializeMessage().toString("base64");
    const fee = (
      await rpc("getFeeForMessage", [message, { commitment: "confirmed" }])
    ).value;
    check(Number.isSafeInteger(fee), "Fee unavailable.");
    const wire = tx
      .serialize({ requireAllSignatures: false })
      .toString("base64");
    const simulation = await rpc("simulateTransaction", [
      wire,
      { encoding: "base64", sigVerify: false, commitment: "confirmed" },
    ]);
    check(
      !simulation.value.err,
      "Preflight failed. Check buyer SOL and that each recipient has a funded wallet.",
    );
    quotes.set(o.id, { message, expiry: lastValidBlockHeight });
    return { wire, fee, order: o };
  }
  function record(d) {
    const o = summary(d.id),
      q = quotes.get(d.id),
      tx = Transaction.from(Buffer.from(d.wire, "base64"));
    check(
      q &&
        tx.serializeMessage().toString("base64") === q.message &&
        tx.verifySignatures() &&
        tx.signatures.length === 1,
      "Signature or payment details changed. Nothing submitted.",
    );
    const signature = bs58.encode(tx.signature);
    check(
      run(
        "UPDATE orders SET state='pending',signature=?,wire=?,expiry=? WHERE id=? AND state IN ('complete','cancelled','interrupted','failed')",
        signature,
        tx.serialize().toString("base64"),
        q.expiry,
        o.id,
      ).changes === 1,
      "Payment already recorded.",
    );
    quotes.delete(o.id);
  }
  async function reconcile(id, submit = false, call = rpc) {
    const o = one(
      "SELECT * FROM orders WHERE id=? AND state IN ('pending','expired')",
      id,
    );
    if (!o) return summary(id);
    const s = (
      await call("getSignatureStatuses", [
        [o.signature],
        { searchTransactionHistory: true },
      ])
    ).value[0];
    if (s?.confirmationStatus === "finalized") {
      run(
        "UPDATE orders SET state=?,wire=NULL WHERE id=? AND signature=?",
        s.err ? "failed" : "paid",
        id,
        o.signature,
      );
    } else if (!s) {
      const height = await call("getBlockHeight", [
        { commitment: "finalized" },
      ]);
      if (height > o.expiry) {
        const again = (
          await call("getSignatureStatuses", [
            [o.signature],
            { searchTransactionHistory: true },
          ])
        ).value[0];
        if (!again) {
          const tx = await call("getTransaction", [
            o.signature,
            {
              commitment: "finalized",
              encoding: "json",
              maxSupportedTransactionVersion: 0,
            },
          ]);
          const state = tx?.meta
            ? tx.meta.err
              ? "failed"
              : "paid"
            : o.state === "expired" && height > o.expiry + 150
              ? "failed"
              : "expired";
          run(
            "UPDATE orders SET state=?,wire=NULL WHERE id=? AND signature=? AND state=?",
            state,
            id,
            o.signature,
            o.state,
          );
        }
      } else if (submit)
        await call("sendTransaction", [
          o.wire,
          {
            encoding: "base64",
            preflightCommitment: "confirmed",
            maxRetries: 3,
          },
        ]);
    }
    return summary(id);
  }
  async function handle(path, d) {
    if (path === "/net/market" && d.premium)
      return require("./epoch.cjs").premium(history().orders, d);
    if (path === "/net/market") return history();
    if (path === "/net/prepare") return prepare(d);
    if (path === "/net/submit") {
      record(d);
      return reconcile(d.id, true);
    }
    if (path === "/net/check") return reconcile(d.id, !!d.retry);
    throw Error("Unknown action");
  }
  return {
    offer,
    start,
    credit,
    finish,
    handle,
    earnings,
    record,
    reconcile,
    snapshot,
    close: () => db.close(),
  };
};
