if (typeof importScripts === "function") importScripts("engine.js");
const execute = typeof module === "object" ? require("./engine.js").run : run;
function branch({ initial, seed, depth, steps }, id) {
  if (
    ![initial, seed, depth, steps, id].every(Number.isInteger) ||
    initial < 0 ||
    initial > 65535 ||
    seed < 0 ||
    seed > 65535 ||
    depth < 1 ||
    depth > 8 ||
    steps < depth + 1 ||
    steps > 10000 ||
    id < 0 ||
    id >= 2 ** depth
  )
    throw Error("Invalid path");
  const at = (i) => Math.floor((i * steps) / (depth + 1));
  const mask = (i) => ((id >> (depth - i)) & 1) << ((i - 1) % 16);
  let x = initial,
    states = [x];
  for (let i = 1; i <= depth; i++) {
    x = execute(x, at(i - 1), at(i), seed) ^ mask(i);
    states.push(x);
  }
  x = execute(x, at(depth), steps, seed);
  states.push(x);
  for (let i = depth; i >= 1; i--)
    x = execute(x, at(i + 1), at(i), seed) ^ mask(i);
  return { id, states, recovered: execute(x, at(1), 0, seed) };
}
if (typeof module === "object") module.exports = branch;
else
  self.onmessage = ({ data: { config, start, end } }) =>
    self.postMessage(
      Array.from({ length: end - start }, (_, i) => branch(config, i + start)),
    );
