const { test } = require("node:test");
const assert = require("node:assert/strict");
const { token } = require("../metadata.cjs");
const asset = {
  token_info: { decimals: 9 },
  content: { metadata: { name: {}, symbol: "ABC\u202eDEF" } },
};
const row = {
  address: "So11111111111111111111111111111111111111112",
  amount: "18446744073709551615",
  decimals: 9,
};
const read = (patch) => token(asset, { value: [{ ...row, ...patch }] });
test("retain u64 precision while removing invalid display fields", () => {
  const data = read({});
  assert.deepEqual(data.largest, [row]);
  assert.equal(data.name, undefined);
  assert.equal(data.symbol, "ABCDEF");
});
test("reject overflow, numeric coercion, mismatched decimals and malformed accounts", () => {
  for (const amount of ["18446744073709551616", "-1", "1e5", 123, null])
    assert.throws(() => read({ amount }));
  assert.throws(() => read({ decimals: 10 }));
  assert.throws(() => read({ address: "z".repeat(32) }));
});
