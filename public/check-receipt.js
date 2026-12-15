importScripts("/engine.js");
onmessage = async ({ data: j }) => {
  try {
    const { seed, start, steps, count, parts } = j;
    if (
      ![seed, start].every((n) => Number.isInteger(n) && n >= 0 && n < 65536) ||
      steps !== 10000 ||
      ![4096, 16384, 65536].includes(count) ||
      !Array.isArray(parts) ||
      parts.length !== count / 256
    )
      throw Error();
    for (const [i, p] of parts.entries()) {
      if (
        p.start !== ((start + i * 256) & 65535) ||
        !Array.isArray(p.values) ||
        p.values.length !== 256 ||
        !p.values.every((v) => Number.isInteger(v) && v >= 0 && v <= 65535)
      )
        throw Error();
    }
    const bytes = new TextEncoder().encode(
      JSON.stringify([seed, start, steps, parts.map((p) => p.values)]),
    );
    const hash = Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    if (hash !== j.digest) throw Error();
    const state = Uint16Array.from(parts.flatMap((p) => p.values));
    for (let i = steps - 1; i >= 0; i--) {
      const { t, a, b, type } = gate(i, seed);
      const mask = type === 0 ? 0 : type === 1 ? 1 << a : (1 << a) | (1 << b);
      for (let k = 0; k < count; k++)
        if ((state[k] & mask) === mask) state[k] ^= 1 << t;
    }
    if (!state.every((v, i) => v === ((start + i) & 65535))) throw Error();
    postMessage(
      "Verified " +
        count.toLocaleString() +
        " inputs and SHA-256 digest. Worker identity and timings are self-reported.",
    );
  } catch {
    postMessage(
      "Invalid receipt. Check the program, input range, results and digest.",
    );
  }
};
