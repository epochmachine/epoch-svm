const { test } = require("node:test");
const assert = require("node:assert/strict");
const endpoint = require("../rpc.cjs");

test("RPC fails closed with no key and treats the key as a single parameter", () => {
  delete process.env.HELIUS_API_KEY;
  assert.throws(endpoint, /not configured/);
  process.env.HELIUS_API_KEY = "test&other=foo#example";
  const url = new URL(endpoint());
  assert.equal(url.origin, "https://mainnet.helius-rpc.com");
  assert.deepEqual([...url.searchParams], [["api-key", process.env.HELIUS_API_KEY]]);
});
