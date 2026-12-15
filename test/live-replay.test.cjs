const assert = require("node:assert/strict");
const { test } = require("node:test");
const compare = require("../scripts/live-replay.cjs");
const report = {
  slot: 1,
  parallelRounds: 2,
  transfers: [1, 2].map((index) => ({
    index,
    signature: "tx" + index,
    cu: 150,
    fee: 5000,
    post: ["12", "99"],
  })),
};
const live = {
  slot: 1,
  rounds: 2,
  count: 4,
  results: report.transfers.map((row) => ({ ...row, ok: true })).reverse(),
};
test("parallel completion order does not change replay identity", () =>
  compare(report, live, 4));
test("reject missing, duplicated and altered live results", () => {
  for (const patch of [
    { slot: 2 },
    { count: 1 },
    { rounds: 3 },
    { results: [] },
    { results: [live.results[0], live.results[0]] },
  ])
    assert.throws(() => compare(report, { ...live, ...patch }, 4));
  for (const patch of [
    { ok: false },
    { signature: "other" },
    { post: ["13", "98"] },
    { fee: 1 },
    { cu: 1 },
  ]) {
    const results = [{ ...live.results[0], ...patch }, live.results[1]];
    assert.throws(() => compare(report, { ...live, results }, 4));
  }
});
