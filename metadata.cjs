const { default: base58 } = require("bs58");
const decimals = (n) => Number.isInteger(n) && n >= 0 && n <= 255;
function label(value, max) {
  if (typeof value !== "string") return undefined;
  return value
    .slice(0, max)
    .replace(/[\x00-\x1f\x7f<>\u202a-\u202e\u2066-\u2069]/g, "")
    .trim();
}
function token(asset, response) {
  const meta = asset?.content?.metadata;
  const dec = asset?.token_info?.decimals;
  if (!decimals(dec) || !Array.isArray(response?.value))
    throw Error("Invalid asset response");
  const largest = response.value.slice(0, 10).map((row) => {
    const { address, amount, decimals: d } = row || {};
    if (
      typeof address !== "string" ||
      !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address) ||
      base58.decode(address).length !== 32 ||
      d !== dec ||
      typeof amount !== "string" ||
      !/^(0|[1-9]\d{0,19})$/.test(amount) ||
      BigInt(amount) > 0xffffffffffffffffn
    )
      throw Error("Invalid holder data");
    return { address, amount, decimals: d };
  });
  return {
    name: label(meta?.name, 128),
    symbol: label(meta?.symbol, 32),
    dec,
    largest,
  };
}
module.exports = { token, label };
