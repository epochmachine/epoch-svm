function pack(text, slot) {
  const { result: b, error } = JSON.parse(
    text.replace(
      /("(?:pre|post)Balances"\s*:\s*\[)([\d,\s]*)\]/g,
      (_, p, a) => p + a.replace(/\d+/g, (n) => '"' + n + '"') + "]",
    ),
  );
  if (!b?.transactions?.length) throw Error(error?.message || "No block");
  let keys = [],
    map = new Map();
  let tx = b.transactions.map(({ transaction: t, meta: m }) => {
    if (
      !m ||
      t.accountKeys.length !== m.preBalances.length ||
      m.preBalances.length !== m.postBalances.length
    )
      throw Error("Incomplete block");
    return [
      t.signatures[0],
      m.fee,
      !!m.err,
      t.accountKeys.map(({ pubkey, writable }, i) => {
        if (!map.has(pubkey)) {
          map.set(pubkey, keys.length);
          keys.push(pubkey);
        }
        let a = m.preBalances[i],
          z = m.postBalances[i];
        if (typeof a !== "string" || typeof z !== "string")
          throw Error("Inexact integer");
        return [map.get(pubkey), +writable, a, z];
      }),
    ];
  });
  return { slot, blockhash: b.blockhash, time: b.blockTime, keys, tx };
}
let cache, pending;
async function rpc(method, params) {
  let response = await fetch(require("./rpc.cjs")(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
    signal: AbortSignal.timeout(16000),
  });
  if (!response.ok) throw Error("RPC unavailable");
  return response.text();
}
async function latest() {
  let slot = JSON.parse(
    await rpc("getSlot", [{ commitment: "finalized" }]),
  ).result;
  if (!Number.isSafeInteger(slot)) throw Error("No slot");
  return pack(
    await rpc("getBlock", [
      slot,
      {
        commitment: "finalized",
        transactionDetails: "accounts",
        maxSupportedTransactionVersion: 1,
        rewards: false,
      },
    ]),
    slot,
  );
}
async function serve(req, res) {
  try {
    if (!cache || Date.now() - cache.at > 30000) {
      pending ??= latest()
        .then((data) => (cache = { data, at: Date.now() }))
        .finally(() => (pending = null));
      await pending;
    }
    res
      .writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(cache.data));
  } catch {
    res.writeHead(503).end("No finalized slot available");
  }
}
module.exports = { pack, serve };

module.exports.specific = async (slot, res) => {
  try {
    let data = pack(
      await rpc("getBlock", [
        slot,
        {
          commitment: "finalized",
          transactionDetails: "accounts",
          maxSupportedTransactionVersion: 1,
          rewards: false,
        },
      ]),
      slot,
    );
    res
      .writeHead(200, { "Content-Type": "application/json" })
      .end(JSON.stringify(data));
  } catch {
    res.writeHead(404).end("{}");
  }
};
module.exports.readAccounts = async (slot) =>
  pack(
    await rpc("getBlock", [
      slot,
      {
        commitment: "finalized",
        transactionDetails: "accounts",
        maxSupportedTransactionVersion: 1,
        rewards: false,
      },
    ]),
    slot,
  );
