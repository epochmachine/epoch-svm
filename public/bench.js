importScripts("engine.js");
onmessage = ({ data: { n, seed, initial } }) => {
  let raw = [],
    ok = true,
    arr = new Uint16Array(n + 1);
  run(initial, 0, 20000, seed);
  for (let i = 0; i < 5; i++) {
    let start = performance.now();
    arr[0] = initial;
    for (let j = 0; j < n; j++) arr[j + 1] = applyGate(arr[j], j, seed);
    let stored = performance.now(),
      a = arr[0],
      read = performance.now(),
      v = run(initial, 0, n, seed),
      end = performance.now(),
      b = run(v, n, 0, seed),
      done = performance.now();
    raw.push([stored - start, read - stored, end - read, done - end]);
    ok = ok && a === initial && b === a && v === arr[n];
  }
  postMessage({
    n,
    seed,
    initial,
    ok,
    bytes: arr.byteLength,
    columns: ["store", "read", "forward", "inverse"],
    unit: "ms",
    raw,
    times: raw[0].map((_, j) => raw.map((x) => x[j]).sort((a, b) => a - b)[2]),
  });
};
