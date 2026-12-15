const test = require("node:test"),
  assert = require("node:assert/strict"),
  s = require("solana-legacy"),
  p = require("../public/epoch-plan.js")(s),
  e = require("../epoch.cjs");
const key = () => s.Keypair.generate();
const w = key(),
  tmp = key(),
  q = {
    order: {
      digest: "a".repeat(64),
      shares: [1, 2].map((tasks) => ({
        wallet: String(key().publicKey),
        tasks,
      })),
    },
    price: 1e7,
    treasury: "Co5HfyUzagBhqBabLDshJUyyGudDTds2MKoTAYHCFGvR",
    burn: 5000,
    rent: 2039280,
    temp: tmp.publicKey,
  };
test("premium shares and verified receipt", () => {
  const tx = p.payment(w.publicKey, q);
  assert.deepEqual(
    p.split(q.order, q.price, q.treasury).map((x) => x[1]),
    [1000000, 2000000, 2000000],
  );
  tx.feePayer = w.publicKey;
  tx.recentBlockhash = String(key().publicKey);
  const wire = () => {
    tx.sign(w, tmp);
    return {
      meta: { err: null },
      transaction: [tx.serialize().toString("base64")],
    };
  };
  assert.equal(e.receipt(wire()).burn, 5000);
  assert.equal(e.receipt({ ...wire(), meta: { err: "failure" } }), undefined);
  tx.instructions.at(-3).keys[1].pubkey = key().publicKey;
  assert.equal(e.receipt(wire()), undefined);
});
test("reject self-payment or too many recipients", () => {
  assert.throws(() => p.payment(new s.PublicKey(q.treasury), q));
  assert.throws(() =>
    p.split({ shares: Array(3).fill(q.order.shares[0]) }, 1e7, q.treasury),
  );
});
test("stake and withdrawal use the same wallet-specific vault", () => {
  const a = p.stake(w.publicKey, 0, 1e11).instructions.at(-1),
    b = p.stake(w.publicKey, 2, 0).instructions.at(-1);
  assert.ok(a.keys[2].pubkey.equals(b.keys[2].pubkey));
  assert.ok(!a.keys[2].pubkey.equals(p.account(w.publicKey)));
});
