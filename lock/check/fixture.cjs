const s = require("solana-legacy"),
  p = require("../../public/epoch-plan.js")(s),
  k = s.Keypair.generate(),
  w = k.publicKey;
const a = Buffer.alloc(165);
p.mint.toBuffer().copy(a);
w.toBuffer().copy(a, 32);
a.writeBigUInt64LE(1000n, 64);
a[108] = 1;
const rows = [
  [0, 1001, 99, false],
  [0, 500, 100, true],
  [0, 500, 101, true],
  [2, 0, 102, false],
  [1, 0, 103, true],
  [0, 10, 104, false],
  [2, 0, 604902, false],
  [2, 0, 604903, true],
  [2, 0, 604904, false],
].map(([op, n, t, ok]) => {
  let tx = p.stake(w, op, n);
  tx.feePayer = w;
  tx.recentBlockhash = String(s.Keypair.generate().publicKey);
  tx.sign(k);
  return [tx.serialize().toString("base64"), t, ok];
});
console.log(
  JSON.stringify({
    id: String(p.lock),
    w: String(w),
    token: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
    user: String(p.account(w)),
    account: a.toString("base64"),
    rows,
  }),
);
