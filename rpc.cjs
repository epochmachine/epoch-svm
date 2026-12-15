// Only the API key varies by installation. Never accept an upstream URL from a client.
module.exports = function endpoint() {
  const key = process.env.HELIUS_API_KEY?.trim();
  if (!key) throw new Error("Solana RPC is not configured");
  const url = new URL("https://mainnet.helius-rpc.com/");
  url.searchParams.set("api-key", key);
  return url.href;
};
