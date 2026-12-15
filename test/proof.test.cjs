const { test } = require("node:test");
const assert = require("node:assert/strict");
const { groth16 } = require("../runtime/node_modules/snarkjs");
test("Groth16 accepts a controlled flip and rejects a changed result bit", async () => {
  const key = require("../public/vk.json");
  const { proof, publicSignals: s } = await groth16.fullProve(
    { start: 2, nonce: 42, code: [513, ...Array(27).fill(0)] },
    "public/circuit.wasm",
    "public/epoch.zkey",
    undefined,
    undefined,
    { singleThread: true },
  );
  try {
    assert.equal(s[2], "1");
    assert.equal(await groth16.verify(key, s, proof), true);
    s[2] = "0";
    assert.equal(await groth16.verify(key, s, proof), false);
  } finally {
    await globalThis.curve_bn128?.terminate();
  }
});
