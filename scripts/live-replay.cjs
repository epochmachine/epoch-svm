// Read-only historical replay. No wallet, RPC credentials or signing are involved.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const origin = "https://epochmachine.live";
function compare(report, live, workers) {
  assert.equal(live.slot, report.slot);
  assert.equal(live.count, workers);
  assert.equal(
    live.rounds,
    workers === 1 ? report.serialRounds : report.parallelRounds,
  );
  assert.equal(live.results.length, report.transfers.length);
  for (const row of live.results) assert.equal(row.ok, true);
  const actual = live.results
    .map(({ index, signature, cu, fee, post }) => ({
      index,
      signature,
      cu,
      fee,
      post,
    }))
    .sort((a, b) => a.index - b.index);
  assert.deepEqual(actual, report.transfers);
}
async function check() {
  const report = JSON.parse(fs.readFileSync("replay.json", "utf8"));
  assert.equal(report.slot, 481840064);
  assert.equal(report.transfers.length, 8);
  const summary = [
    "## Live historical replay",
    "",
    origin + " · Solana slot " + report.slot,
    "",
    "Workers | Rounds | Matching transactions",
    "--- | --- | ---",
  ];
  for (const n of [1, 4]) {
    const response = await fetch(
      origin + "/execute?source=recorded&workers=" + n,
      {
        method: "POST",
        headers: { Origin: origin },
        redirect: "error",
        signal: AbortSignal.timeout(60000),
      },
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    compare(report, result, n);
    summary.push(
      n + " | " + result.rounds + " | " + result.results.length + "/8",
    );
  }
  summary.push(
    "",
    "Compared signatures, transaction indexes, fees, compute units and post-balances. This checks one fixture, not the identity of the deployed binary or live payment settlement.",
    "",
  );
  console.log(summary.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary.join("\n"));
}
if (require.main === module)
  check().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
module.exports = compare;
