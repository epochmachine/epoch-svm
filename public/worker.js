importScripts("engine.js");
onmessage = async ({ data: { initial, seed, steps } }) => {
  const hash = async (data) =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(JSON.stringify(data)),
        ),
      ),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("");
  let v = initial,
    trace = [v];
  for (let i = 0; i < steps; i++) trace.push((v = applyGate(v, i, seed)));
  let recovered = run(v, steps, 0, seed),
    record = {
      version: "T1-16/v1",
      initial,
      seed,
      steps,
      final: v,
      recovered,
      traceHash: await hash(trace),
    };
  postMessage({ ...record, digest: await hash(record) });
};
