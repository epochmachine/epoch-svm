const { test } = require("node:test");
const assert = require("node:assert/strict");
const { compare, parse } = require("../scripts/mainnet-check.cjs");
const tasks = require("../runtime/tasks.json");
const report = require("../evidence/slot-481840064.json");
function fixture() {
  const block = {
    blockhash: "285An4YuwyKHh2MrAY2KwKJNcEWbAiUhRDxDR7v2hLWM",
    transactions: [],
  };
  const raw = { blockhash: block.blockhash, transactions: [] };
  for (const t of tasks) {
    raw.transactions[t.index] = { transaction: [t.wire, "base64"] };
    block.transactions[t.index] = {
      transaction: {
        signatures: [t.signature],
        message: { accountKeys: t.accounts.map((a) => a[0]) },
      },
      meta: {
        err: null,
        fee: t.fee,
        computeUnitsConsumed: report.transfers.find((r) => r.index === t.index)
          .cu,
        preBalances: t.accounts.map((a) => a[2]),
        postBalances: t.accounts.map((a) => a[3]),
      },
    };
  }
  return [block, raw];
}
test("preserve lamports above the safe JavaScript integer range", () => {
  assert.deepEqual(parse("[0,9007199254740993,18446744073709551615]"), [
    0,
    "9007199254740993",
    "18446744073709551615",
  ]);
});
test("reject block substitution and alterations to either RPC encoding", () => {
  compare(...fixture());
  for (const change of [
    (a, b) => (b.blockhash = "other"),
    (a, b) => (b.transactions[76].transaction[0] = "wrong"),
    (a) => (a.transactions[76].meta.postBalances[0] = "0"),
    (a) => (a.transactions[76].transaction.signatures[0] = "wrong"),
    (a) => a.transactions[76].meta.computeUnitsConsumed++,
    (a) => a.transactions[76].meta.fee++,
  ]) {
    const pair = fixture();
    change(...pair);
    assert.throws(() => compare(...pair));
  }
});
