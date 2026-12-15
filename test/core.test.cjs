const { test } = require("node:test");
const assert = require("node:assert/strict");
const { run } = require("../engine.cjs");
const { batch, rounds } = require("../runtime/coordinator.cjs");
const tasks = require("../runtime/tasks.json");
const fs = require("node:fs");
test("all 65536 inputs round-trip through the same gate sequence", () => {
  for (let x = 0; x <= 65535; x++)
    assert.equal(run(run(x, 0, 64, 123), 64, 0, 123), x);
});
test("Rust browser kernel agrees with scalar JS including wraparound", async () => {
  const {
    instance: { exports: e },
  } = await WebAssembly.instantiate(fs.readFileSync("public/sweep.wasm"));
  const p = e.sweep(423, 65200, 1024, 500);
  const values = new Uint16Array(e.memory.buffer, p, 1024);
  values.forEach((v, i) =>
    assert.equal(v, run((65200 + i) & 65535, 0, 500, 423)),
  );
});
test("readers can share a wave but writes serialize across earlier reads and writes", () => {
  const row = (w) => ({ accounts: [["a", w]] });
  assert.deepEqual(
    rounds([row(0), row(0), row(1), row(1), row(0)], 2).map((r) => r.length),
    [2, 1, 1, 1],
  );
});
test("historical transfers reproduce fees and balances after checkpoint restore", async () => {
  assert.ok(tasks.length);
  for (const n of [1, 4]) {
    const { results } = await batch(tasks, n);
    assert.equal(results.length, tasks.length);
    for (const r of results) assert.equal(r.ok, true, r.signature);
  }
});
test("reject a modified wire signature and incorrect historical fee", async () => {
  const wire = Buffer.from(tasks[0].wire, "base64");
  wire[2] ^= 1;
  for (const patch of [
    { wire: wire.toString("base64") },
    { fee: tasks[0].fee + 1 },
  ]) {
    const { results } = await batch([{ ...tasks[0], ...patch }], 1);
    assert.equal(results[0].ok, false);
  }
});
test("reject changed budget and duplicate work, restore earnings without a payout", () => {
  const ledger = require("../market.cjs");
  const db = ledger({});
  const wallet = require("solana-legacy")
    .Keypair.generate()
    .publicKey.toBase58();
  const peer = db.offer({ paid: true, wallet, rate: 7 });
  const job = {
    id: "test",
    started: 1,
    parts: [{}, {}],
    seed: 7,
    start: 0,
    count: 2,
  };
  const start = (cap) =>
    db.start(job, { cap, offers: [peer.offer] }, new Map([["worker", peer]]));
  assert.throws(() => start(13), /Budget/);
  start(14);
  const claim = () => db.credit(job, peer, { start: 0 }, [2]);
  claim();
  assert.throws(claim, /UNIQUE/);
  const saved = JSON.parse(JSON.stringify(db.snapshot()));
  db.close();
  const other = ledger(saved);
  const [entry] = other.earnings(wallet);
  assert.equal(entry.amount, 7);
  assert.equal(entry.signature, null);
  other.close();
});
