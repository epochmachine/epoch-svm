const { experiment, entropy, distance } = require("../public/entropy.js"),
  { run } = require("../public/engine.js"),
  test = require("node:test"),
  assert = require("node:assert/strict");
test("single-bit flips recover exactly including edge cases", () => {
  for (const [a, s, n] of [
    [0, 0, 64],
    [65535, 65535, 512],
    [42333, 42, 10000],
  ]) {
    const r = experiment(a, s, n);
    assert.equal(r.mean[0], 1);
    assert.equal(r.samples.at(-1).at, n);
    assert.equal(new Set(r.rows.map((x) => x.states[n])).size, 17);
    for (const [i, x] of r.rows.entries()) {
      assert.equal(x.input, i ? a ^ (1 << (i - 1)) : a);
      assert.equal(x.recovered, x.input);
      assert.equal(x.states[n], run(x.input, 0, n, s));
    }
  }
});
test("entropy and distance", () => {
  assert.equal(entropy(0), 0);
  assert.equal(entropy(17), 0);
  assert.equal(distance(65535), 16);
  assert.equal(distance(0), 0);
  const r = experiment(0, 42, 64);
  for (const h of r.samples[0].h)
    assert.ok(Math.abs(h - 0.3227569588973982) < 1e-10);
  for (const s of r.samples) assert.ok(s.h.every((v) => v >= 0 && v <= 1));
  assert.throws(() => experiment(0, 0, 10001));
});
