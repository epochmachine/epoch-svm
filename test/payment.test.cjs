process.env.HELIUS_API_KEY = "offline-fixture";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Keypair, Transaction, SystemInstruction } = require("solana-legacy");
test("signatures bind the quoted provider and amount across requests", async (t) => {
  const buyer = Keypair.generate(),
    provider = Keypair.generate().publicKey.toBase58();
  const replies = {
    getGenesisHash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
    getLatestBlockhash: {
      value: {
        blockhash: Keypair.generate().publicKey.toBase58(),
        lastValidBlockHeight: 123,
      },
    },
    getFeeForMessage: { value: 5000 },
    simulateTransaction: { value: { err: null } },
  };
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const { method } = JSON.parse(options.body);
    assert.ok(Object.hasOwn(replies, method), method);
    return Response.json({ result: replies[method] });
  });
  const ledger = require("../market.cjs");
  const db = ledger({});
  const peer = db.offer({ wallet: provider, paid: true, rate: 13 });
  const job = {
    id: "receipt",
    parts: [{}],
    started: 1,
    seed: 3,
    start: 0,
    count: 1,
  };
  db.start(job, { offers: [peer.offer], cap: 13 }, new Map([["peer", peer]]));
  db.credit(job, peer, { start: 0 }, [123]);
  db.finish({ ...job, finished: true, digest: "example" });
  const { wire } = await db.handle("/net/prepare", {
    id: job.id,
    payer: buyer.publicKey.toBase58(),
  });
  const next = ledger(JSON.parse(JSON.stringify(db.snapshot())));
  db.close();
  t.after(() => next.close());
  function sign(mutate) {
    const tx = Transaction.from(Buffer.from(wire, "base64"));
    const ix = tx.instructions[0];
    const transfer = SystemInstruction.decodeTransfer(ix);
    assert.equal(transfer.lamports, 13n);
    assert.equal(transfer.toPubkey.toBase58(), provider);
    mutate(ix);
    tx.sign(buyer);
    return { id: job.id, wire: tx.serialize().toString("base64") };
  }
  assert.throws(
    () => next.record(sign((ix) => ix.data[4]++)),
    /details changed/,
  );
  assert.throws(
    () =>
      next.record(
        sign((ix) => (ix.keys[1].pubkey = Keypair.generate().publicKey)),
      ),
    /details changed/,
  );
  const original = sign(() => {});
  next.record(original);
  assert.equal(next.earnings(provider)[0].state, "pending");
  assert.throws(() => next.record(original), /details changed/);
});
