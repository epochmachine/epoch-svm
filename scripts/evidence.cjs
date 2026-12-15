const assert = require("node:assert/strict");
const fs = require("node:fs");
const { batch } = require("../runtime/coordinator.cjs");
const tasks = require("../runtime/tasks.json");
async function capture(lanes) {
  const { slot, rounds, results } = await batch(tasks, lanes);
  assert.equal(results.length, 8);
  assert.ok(results.every((r) => r.ok));
  return {
    slot,
    rounds,
    results: results
      .map(({ index, signature, cu, fee, post }) => ({
        index,
        signature,
        cu,
        fee,
        post,
      }))
      .sort((a, b) => a.index - b.index),
  };
}
async function main() {
  const serial = await capture(1),
    parallel = await capture(4);
  assert.deepEqual(serial.results, parallel.results);
  const report = {
    slot: serial.slot,
    serialRounds: serial.rounds,
    parallelRounds: parallel.rounds,
    transfers: serial.results,
  };
  fs.writeFileSync("replay.json", JSON.stringify(report, null, 2) + "\n");
  console.log(
    "Matched",
    report.transfers.length,
    "transfers at slot",
    report.slot,
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
