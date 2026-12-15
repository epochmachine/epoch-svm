const web3 = require("solana-legacy"),
  { PublicKey, Keypair, Transaction } = web3,
  p = require("./public/epoch-plan.js")(web3),
  bs = require("bs58").default;
const endpoint = require("./rpc.cjs");
async function rpc(method, params = []) {
  const r = await fetch(
    typeof endpoint === "function" ? endpoint() : endpoint,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
    },
  );
  if (!r.ok) throw Error("Mainnet unavailable");
  const x = await r.json();
  if (x.error) throw Error(method + " unavailable");
  return x.result;
}
const cfg = { encoding: "base64", commitment: "finalized" };
const buf = (a) => Buffer.from(a.data[0], "base64");
function position(data) {
  if (data.length !== 16) throw Error("Invalid stake");
  return {
    amount: Number(data.readBigUInt64LE()),
    unlock: Number(data.readBigInt64LE(8)),
  };
}
const price = 10000000,
  treasury = "Co5HfyUzagBhqBabLDshJUyyGudDTds2MKoTAYHCFGvR";
function configured() {
  try {
    p.split({ shares: [{ wallet: treasury, tasks: 1 }] }, price, treasury);
    return true;
  } catch {
    return false;
  }
}
function receipt(t) {
  if (!t?.meta || t.meta.err) return;
  try {
    const tx = Transaction.from(Buffer.from(t.transaction[0], "base64")),
      ix = tx.instructions;
    const digest = ix.at(-1).data.toString().split("/").at(-1);
    const burn = Number(ix[4].data.readBigUInt64LE(1)),
      temp = ix[1].keys[1].pubkey,
      rent = Number(ix[1].data.readBigUInt64LE(4)) - price / 2;
    const shares = ix
      .slice(6, -3)
      .map((i) => ({
        wallet: i.keys[1].pubkey.toString(),
        tasks: Number(i.data.readBigUInt64LE(4)),
      }));
    if (shares.reduce((a, b) => a + b.tasks, 0) !== (price * 3) / 10) return;
    const check = p.payment(tx.feePayer, {
      treasury,
      temp,
      rent,
      price,
      burn,
      order: { digest, shares },
    });
    check.feePayer = tx.feePayer;
    check.recentBlockhash = tx.recentBlockhash;
    if (!check.serializeMessage().equals(tx.serializeMessage())) return;
    return {
      signature: bs.encode(tx.signature),
      digest,
      burn,
      price,
      workers: shares.length,
    };
  } catch {
    return;
  }
}
async function status(address) {
  const w = address ? new PublicKey(address) : null;
  const {
    value: [m, program, stake],
  } = await rpc("getMultipleAccounts", [
    [p.mint, p.lock, ...(w ? [p.state(w)] : [])].map(String),
    cfg,
  ]);
  if (!m || buf(m)[44] !== 6) throw Error("Mint unavailable");
  const ready = !!program?.executable,
    active = configured();
  let staked = null,
    locked = null;
  if (ready) {
    const rows = await rpc("getProgramAccounts", [
      String(p.lock),
      { ...cfg, filters: [{ dataSize: 16 }] },
    ]);
    staked = locked = 0;
    for (const { account } of rows) {
      const a = position(buf(account));
      locked += a.amount;
      if (!a.unlock) staked += a.amount;
    }
  }
  let receipts = null;
  if (active) {
    const rows = await rpc("getSignaturesForAddress", [
      String(p.marker),
      { limit: 20, commitment: "finalized" },
    ]);
    receipts = (
      await Promise.all(
        rows
          .filter((r) => !r.err)
          .map(async (r) =>
            receipt(
              await rpc("getTransaction", [
                r.signature,
                { ...cfg, maxSupportedTransactionVersion: 0 },
              ]),
            ),
          ),
      )
    ).filter(Boolean);
  }
  return {
    supply: Number(buf(m).readBigUInt64LE(36)),
    staked,
    locked,
    ready,
    position:
      stake && stake.owner === String(p.lock)
        ? position(buf(stake))
        : { amount: 0, unlock: 0 },
    price: active ? price : null,
    treasury: active ? treasury : null,
    receipts,
  };
}
async function quote(w, order, cost = price, to = treasury) {
  const temp = Keypair.generate();
  const [
    rent,
    {
      value: { blockhash },
    },
    before,
  ] = await Promise.all([
    rpc("getMinimumBalanceForRentExemption", [165]),
    rpc("getLatestBlockhash", [{ commitment: "confirmed" }]),
    rpc("getAccountInfo", [
      String(p.account(w)),
      { ...cfg, commitment: "confirmed" },
    ]),
  ]);
  const q = {
    price: cost,
    treasury: to,
    order,
    burn: 1,
    rent,
    temp: String(temp.publicKey),
    blockhash,
  };
  async function simulate() {
    const tx = p.payment(w, q);
    tx.feePayer = w;
    tx.recentBlockhash = blockhash;
    const b = tx.serialize({ requireAllSignatures: false });
    const { value: r } = await rpc("simulateTransaction", [
      b.toString("base64"),
      {
        encoding: "base64",
        commitment: "confirmed",
        sigVerify: false,
        accounts: { encoding: "base64", addresses: [String(p.account(w))] },
      },
    ]);
    if (r.err)
      throw Error(
        "Preflight failed. Check SOL balance and pool availability. " +
          JSON.stringify(r.err).slice(0, 100),
      );
    return { tx, amount: Number(buf(r.accounts[0]).readBigUInt64LE(64)) };
  }
  const first = await simulate();
  const previous = before.value
    ? Number(buf(before.value).readBigUInt64LE(64))
    : 0;
  q.burn = Math.floor((first.amount + 1 - previous) * 0.995);
  const last = await simulate();
  if (last.amount < previous) throw Error("Refresh quote");
  last.tx.partialSign(temp);
  return { ...q, signature: bs.encode(last.tx.signatures[1].signature) };
}
module.exports = { rpc, status, receipt, position, quote, configured };
module.exports.premium = async (orders, d) => {
  const o = orders.find((o) => o.id === d.premium);
  if (
    !o ||
    o.state !== "paid" ||
    !o.digest ||
    !o.signature ||
    o.shares.length > 2
  )
    throw Error(
      "Select a settled, complete sweep with one or two worker wallets.",
    );
  const w = new PublicKey(d.payer);
  if (!PublicKey.isOnCurve(w.toBytes())) throw Error("Invalid wallet");
  return quote(w, {
    digest: o.digest,
    shares: o.shares.map(({ wallet, tasks }) => ({ wallet, tasks })),
  });
};
module.exports.serve = async (req, res) => {
  try {
    const url = new URL(req.url, "https://localhost");
    const a = url.searchParams.get("wallet");
    if (a && new PublicKey(a).toString() !== a) throw Error();
    if (url.searchParams.has("block"))
      return res.json(
        (await rpc("getLatestBlockhash", [{ commitment: "confirmed" }])).value,
      );
    res.setHeader("Cache-Control", a ? "no-store" : "public, s-maxage=20");
    return res.json(await status(a));
  } catch {
    return res
      .status(503)
      .json({ error: "Unable to verify mainnet data. Retry shortly." });
  }
};
