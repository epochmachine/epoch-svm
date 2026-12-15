// Standalone verifier. Node 24 built-ins only. Never load wallet or project credentials.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const slot = 481840064;
const hash = "285An4YuwyKHh2MrAY2KwKJNcEWbAiUhRDxDR7v2hLWM";
const endpoint = "https://api.mainnet-beta.solana.com";
const fixtures = require("../runtime/tasks.json");
const receipt = require("../evidence/slot-481840064.json");

function parse(text) {
  // Preserve the original decimal spelling of u64 balances above 2^53.
  return JSON.parse(text, (_, value, context) =>
    typeof value === "number" && !Number.isSafeInteger(value)
      ? context.source
      : value,
  );
}
async function read(encoding) {
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(45000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getBlock",
      params: [
        slot,
        {
          encoding,
          commitment: "finalized",
          maxSupportedTransactionVersion: 1,
          rewards: false,
        },
      ],
    }),
  });
  if (!response.ok) throw Error("Solana RPC HTTP " + response.status);
  const reply = parse(await response.text());
  if (reply.error) throw Error(reply.error.message);
  return reply.result;
}
function compare(decoded, raw, report = receipt) {
  assert.equal(decoded.blockhash, hash);
  assert.equal(raw.blockhash, hash);
  assert.equal(report.slot, slot);
  assert.equal(report.transfers.length, 8);
  assert.equal(new Set(fixtures.map((t) => t.index)).size, 8);
  assert.equal(fixtures.length, 8);
  for (const task of fixtures) {
    const i = task.index;
    assert.equal(task.slot, slot);
    assert.deepEqual(raw.transactions[i].transaction, [task.wire, "base64"]);
    const { transaction, meta } = decoded.transactions[i];
    assert.equal(meta.err, null);
    assert.equal(transaction.signatures[0], task.signature);
    assert.deepEqual(
      transaction.message.accountKeys,
      task.accounts.map((a) => a[0]),
    );
    assert.equal(meta.fee, task.fee);
    for (const [field, k] of [
      ["preBalances", 2],
      ["postBalances", 3],
    ]) {
      assert.deepEqual(
        meta[field].map(String),
        task.accounts.map((a) => a[k]),
      );
    }
    const actual = report.transfers.find((row) => row.index === i);
    assert.deepEqual(actual, {
      index: i,
      signature: transaction.signatures[0],
      cu: meta.computeUnitsConsumed,
      fee: meta.fee,
      post: meta.postBalances.filter((_, n) => task.accounts[n][1]).map(String),
    });
  }
}
async function main() {
  const decoded = await read("json"),
    raw = await read("base64");
  compare(decoded, raw);
  if (process.argv[2])
    compare(decoded, raw, JSON.parse(fs.readFileSync(process.argv[2], "utf8")));
  const lines = [
    "## Solana mainnet check",
    "",
    "Finalized slot " + slot + " · " + hash,
    "",
    "8 of 8 matched against " +
      endpoint +
      " including wire bytes, account keys, signatures, fees, balances and compute units.",
    "",
  ];
  console.log(lines.join("\n"));
  if (process.env.GITHUB_STEP_SUMMARY)
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n"));
}
if (require.main === module)
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
module.exports = { compare, parse };
