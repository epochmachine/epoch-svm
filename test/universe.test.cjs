const test = require("node:test"),
  assert = require("node:assert/strict"),
  branch = require("../public/universe-worker"),
  { run } = require("../public/engine");
for (const depth of [4, 6, 8])
  test("reversible paths depth " + depth, () => {
    const c = { initial: 42333, seed: 42, steps: 10000, depth };
    for (let id = 0; id < 2 ** depth; id++) {
      const row = branch(c, id);
      assert.equal(row.recovered, c.initial);
      let x = c.initial;
      for (let i = 0; i < c.steps; i++) {
        x = run(x, i, i + 1, c.seed);
        for (let j = 1; j <= depth; j++)
          if (
            i + 1 === Math.floor((c.steps * j) / (depth + 1)) &&
            id & (1 << (depth - j))
          )
            x ^= 1 << (j - 1);
      }
      assert.equal(x, row.states.at(-1));
    }
    assert.equal(
      branch(c, 0).states.at(-1),
      run(c.initial, 0, c.steps, c.seed),
    );
    assert.throws(() => branch(c, 2 ** depth));
  });
