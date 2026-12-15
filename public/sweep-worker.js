const moduleReady = WebAssembly.compileStreaming(fetch("/sweep.wasm"));
onmessage = async ({ data: d }) => {
  try {
    const { exports: e } = await WebAssembly.instantiate(await moduleReady);
    const t = performance.now(),
      ptr = e.sweep(d.seed, d.start, d.len, d.steps);
    postMessage({
      values: Array.from(new Uint16Array(e.memory.buffer, ptr, d.len)),
      ms: performance.now() - t,
    });
  } catch {
    postMessage({ error: true });
  }
};
