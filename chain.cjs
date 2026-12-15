const endpoint = require("./rpc.cjs");
const valid = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
  sol = "So11111111111111111111111111111111111111112";
const memory = new Map();
async function cached(k, fn, ttl = 45000) {
  let entry = memory.get(k);
  if (entry && entry.exp > Date.now()) return entry.data;
  if (memory.size > 100) memory.delete(memory.keys().next().value);
  let data = fn();
  memory.set(k, { data, exp: Date.now() + ttl });
  try {
    return await data;
  } catch (e) {
    memory.delete(k);
    throw e;
  }
}
async function rpc(method, params) {
  let response = await fetch(endpoint(), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw Error();
  let raw = await response.text();
  let obj = JSON.parse(
    raw
      .replace(
        /("(?:pre|post)Balances"\s*:\s*\[)([\d,\s]*)\]/g,
        (_, p, a) => p + a.replace(/\d+/g, (n) => '"' + n + '"') + "]",
      )
      .replace(/("lamports"\s*:\s*)(\d+)/g, '$1"$2"'),
  );
  if (obj.error) throw Error();
  return obj.result;
}
const final = { commitment: "finalized" },
  opts = {
    ...final,
    maxSupportedTransactionVersion: 1,
    encoding: "jsonParsed",
  };
async function snapshot(address) {
  const [account, ...sets] = await Promise.all([
    rpc("getAccountInfo", [address, { ...final, encoding: "jsonParsed" }]),
    ...[
      "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
      "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb",
    ].map((programId) =>
      rpc("getTokenAccountsByOwner", [
        address,
        { programId },
        { ...final, encoding: "jsonParsed" },
      ]),
    ),
  ]);
  let tokens = {};
  for (let set of sets)
    for (let row of set.value) {
      let t = row.account.data.parsed.info;
      if (t.tokenAmount.amount === "0") continue;
      let prev = tokens[t.mint]?.raw || 0;
      tokens[t.mint] = {
        raw: String(BigInt(prev) + BigInt(t.tokenAmount.amount)),
        dec: t.tokenAmount.decimals,
      };
    }
  return {
    address,
    slots: [account, ...sets].map((x) => x.context.slot),
    time: Date.now(),
    sol: account.value?.lamports || "0",
    tokens,
  };
}
function decode(t) {
  let m = t.meta,
    msg = t.transaction.message,
    keys = msg.accountKeys.map((x) => x.pubkey),
    tokens = new Map();
  for (let side of ["pre", "post"])
    for (let b of m[side + "TokenBalances"] || []) {
      let owner = b.owner || keys[b.accountIndex],
        id = owner + ":" + b.mint,
        o = tokens.get(id) || {
          owner,
          mint: b.mint,
          dec: b.uiTokenAmount.decimals,
          delta: 0n,
        };
      o.delta += BigInt(b.uiTokenAmount.amount) * (side === "pre" ? -1n : 1n);
      tokens.set(id, o);
    }
  let deltas = Array.from(tokens.values())
    .filter((x) => x.delta !== 0n)
    .map((x) => ({ ...x, delta: String(x.delta) }));
  let balances = keys
    .map((key, i) => ({
      key,
      before: m.preBalances[i],
      after: m.postBalances[i],
    }))
    .filter((x) => x.before !== x.after);
  let steps = [];
  function add(ix, inner) {
    steps.push({
      program: ix.program || ix.programId,
      name: ix.parsed?.type || "Invoke",
      inner,
      memo: typeof ix.parsed === "string" ? ix.parsed : null,
      info: ix.parsed?.info || null,
    });
  }
  msg.instructions.forEach((ix, i) => {
    add(ix, false);
    for (let j of m.innerInstructions?.find((x) => x.index === i)
      ?.instructions || [])
      add(j, true);
  });
  let priority = 0n,
    limit = null;
  for (let ix of msg.instructions)
    if (
      ix.programId === "ComputeBudget111111111111111111111111111111" &&
      ix.data
    ) {
      let v = 0n;
      for (let ch of ix.data)
        v =
          v * 58n +
          BigInt(
            "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz".indexOf(
              ch,
            ),
          );
      let hex = v.toString(16),
        buf = Buffer.from(
          hex.padStart(Math.ceil(hex.length / 2) * 2, "0"),
          "hex",
        );
      if (buf.length === 5 && buf[0] === 2) limit = BigInt(buf.readUInt32LE(1));
      if (buf.length === 9 && buf[0] === 3) priority = buf.readBigUInt64LE(1);
    }
  return {
    sig: t.transaction.signatures[0],
    slot: t.slot,
    time: t.blockTime,
    payer: keys[0],
    failed: !!m.err,
    fee: m.fee,
    priority:
      msg.transactionConfig?.priorityFee != null
        ? String(msg.transactionConfig.priorityFee)
        : priority === 0n
          ? "0"
          : limit
            ? String((limit * priority + 999999n) / 1000000n)
            : null,
    units: m.computeUnitsConsumed,
    balances,
    deltas,
    steps,
    logs: (m.logMessages || [])
      .filter((x) => /^Program log: Instruction:/.test(x))
      .map((x) => x.slice(26)),
  };
}
async function history(addr, cursor, mode) {
  let params = {
    ...opts,
    limit: 50,
    transactionDetails: "full",
    sortOrder: mode === "early" ? "asc" : "desc",
  };
  if (mode === "wallet") params.filters = { tokenAccounts: "balanceChanged" };
  if (cursor) params.paginationToken = cursor;
  let h = await rpc("getTransactionsForAddress", [addr, params]);
  let rows = h.data.map((t) => {
    let x = decode(t);
    let owner = mode === "wallet" ? addr : x.payer,
      b = x.balances.find((o) => o.key === owner);
    let reserves = null,
      launch = "WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh";
    if (
      !x.failed &&
      x.steps.some(
        (o) => o.program === "LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj",
      )
    ) {
      let z = t.meta.postTokenBalances.filter((o) => o.owner === launch);
      let base = z.find((o) => o.mint === addr),
        quote = z.find((o) => o.mint === sol);
      if (base && quote && z.length === 2)
        reserves = {
          raw: base.uiTokenAmount.amount,
          lamports: quote.uiTokenAmount.amount,
        };
    }
    return {
      reserves,
      sig: x.sig,
      slot: x.slot,
      time: x.time,
      owner,
      failed: x.failed,
      fee: x.fee,
      sol: b ? String(BigInt(b.after) - BigInt(b.before)) : "0",
      deltas: x.deltas.filter((o) => o.owner === owner),
      labels: x.logs.slice(0, 14),
      programs: x.steps.filter((o) => !o.inner).map((o) => o.program),
    };
  });
  return { rows, cursor: h.paginationToken || null };
}
async function get(url) {
  let r = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Error();
  return r.json();
}
async function market(id) {
  if (id === sol)
    return {
      symbol: "SOL",
      price: Number(
        (await get("https://api.exchange.coinbase.com/products/SOL-USD/ticker"))
          .price,
      ),
    };
  let pairs = await get("https://api.dexscreener.com/tokens/v1/solana/" + id);
  let p = pairs
    .filter((p) => p.baseToken.address === id && p.priceUsd > 0)
    .sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
  return p
    ? {
        symbol: p.baseToken.symbol,
        price: Number(p.priceUsd),
        pool: p.pairAddress,
        dex: p.dexId,
        liquidity: p.liquidity?.usd,
      }
    : null;
}
async function candles(id, end) {
  let pair = await cached("price" + id, () => market(id));
  if (!pair) throw Error();
  let list;
  if (id === sol) {
    let params = end
      ? "&end=" +
        new Date(end * 1000).toISOString() +
        "&start=" +
        new Date((end - 290 * 86400) * 1000).toISOString()
      : "";
    list = (
      await get(
        "https://api.exchange.coinbase.com/products/SOL-USD/candles?granularity=86400" +
          params,
      )
    ).map((c) => [c[0], c[4]]);
  } else {
    if (!valid.test(pair.pool)) throw Error();
    list = (
      await get(
        "https://api.geckoterminal.com/api/v2/networks/solana/pools/" +
          pair.pool +
          "/ohlcv/hour?limit=1000&currency=usd&token=" +
          id +
          (end ? "&before_timestamp=" + end : ""),
      )
    ).data.attributes.ohlcv_list.map((c) => [c[0], c[4]]);
  }
  return { ...pair, list: list.reverse(), id };
}
async function api(req, res) {
  const u = new URL(req.url, "http://localhost"),
    kind = u.pathname.slice(5),
    addr = u.searchParams.get("id"),
    cur = u.searchParams.get("cursor") || "",
    end = Number(u.searchParams.get("end") || 0);
  function send(data, status = 200) {
    res
      .writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(data));
  }
  if (
    !(kind === "tx"
      ? /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(addr)
      : valid.test(addr)) ||
    (cur && !/^\d+:\d+$/.test(cur)) ||
    !Number.isSafeInteger(end) ||
    end < 0 ||
    end > 1e10
  )
    return send({ error: "Check the address or signature." }, 400);
  try {
    let data = await cached(
      [kind, addr, cur, end].join("/"),
      async () => {
        switch (kind) {
          case "lookup":
            return {
              mint:
                (
                  await rpc("getAccountInfo", [
                    addr,
                    { ...final, encoding: "jsonParsed" },
                  ])
                ).value?.data?.parsed?.type === "mint",
            };
          case "snapshot":
            return snapshot(addr);
          case "tx": {
            let t = await rpc("getTransaction", [addr, opts]);
            return t && decode(t);
          }
          case "wallet":
          case "early":
          case "recent":
            return history(addr, cur, kind);
          case "price":
            return market(addr);
          case "chart":
            return candles(addr, end);
          case "token": {
            let a = await rpc("getAsset", { id: addr });
            let largest = await rpc("getTokenLargestAccounts", [
              addr,
              final,
            ]).catch(() => ({ value: [] }));
            return {
              name: a.content?.metadata?.name,
              symbol: a.content?.metadata?.symbol,
              dec: a.token_info?.decimals,
              largest: largest.value.slice(0, 10),
            };
          }
          default:
            throw Error();
        }
      },
      kind === "snapshot" ? 8000 : 45000,
    );
    if (data == null)
      return send(
        { error: "No matching finalized data or market was found." },
        404,
      );
    send(data);
  } catch {
    send(
      {
        error:
          "Data unavailable for this request. Check the input or retry in a moment.",
      },
      503,
    );
  }
}
module.exports = api;
