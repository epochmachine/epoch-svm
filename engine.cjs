function gate(i, seed) {
  let x = Math.imul(i + seed, 0x9e3779b1) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  let t = x % 16,
    a = (t + 1 + ((x >>> 8) % 15)) % 16,
    b = (t + 1 + ((x >>> 16) % 15)) % 16;
  if (b === a)
    b = (b + 1 + (b + 1 === t || (b === 15 && t === 0) ? 1 : 0)) % 16;
  let type = (x >>> 24) % 3;
  return { t, a, b, type };
}
function applyGate(v, i, seed) {
  let { t, a, b, type } = gate(i, seed);
  return type === 0 || ((v >> a) & 1 && (type === 1 || (v >> b) & 1))
    ? v ^ (1 << t)
    : v;
}
function run(v, start, end, seed) {
  while (start < end) v = applyGate(v, start++, seed);
  while (start > end) v = applyGate(v, --start, seed);
  return v;
}
if (typeof module !== "undefined") module.exports = { gate, run };
