const fixtures = require("./tasks.json");
function worker() {
  return { close() {}, run: require("./worker.cjs") };
}
async function readBlock(slot) {
  let response = await fetch(require("../rpc.cjs")(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: slot ? "getBlock" : "getSlot",
      params: slot
        ? [
            slot,
            {
              encoding: "base64",
              maxSupportedTransactionVersion: 1,
              rewards: false,
              commitment: "finalized",
            },
          ]
        : [{ commitment: "finalized" }],
    }),
    signal: AbortSignal.timeout(22000),
  });
  if (!response.ok) throw Error();
  let x = JSON.parse(
    (await response.text()).replace(
      /("(?:pre|post)Balances"\s*:\s*\[)([\d,\s]*)\]/g,
      (_, p, a) => p + a.replace(/\d+/g, (n) => '"' + n + '"') + "]",
    ),
  ).result;
  if (!x) throw Error();
  return x;
}
async function capture(slot) {
  slot = slot || (await readBlock());
  const block = await readBlock(slot),
    pack = require("../slot.cjs");
  let candidates = block.transactions
    .map(({ transaction, meta }, index) => ({ transaction, meta, index }))
    .filter(
      ({ meta: m }) =>
        m &&
        !m.err &&
        m.preBalances.length <= 12 &&
        m.logMessages?.length &&
        m.logMessages.every((l) =>
          /^Program (11111111111111111111111111111111|ComputeBudget111111111111111111111111111111) (invoke|success)/.test(
            l,
          ),
        ) &&
        m.logMessages.some((l) =>
          l.startsWith("Program 11111111111111111111111111111111 invoke"),
        ),
    );
  let data = await pack.readAccounts(slot);
  if (data.blockhash !== block.blockhash) throw Error();
  return candidates
    .flatMap(({ transaction, meta, index }) => {
      let msg;
      try {
        msg = require("solana-legacy").VersionedTransaction.deserialize(
          Buffer.from(transaction[0], "base64"),
        ).message;
      } catch {
        return [];
      }
      if (
        msg.addressTableLookups.length ||
        !msg.compiledInstructions.every((ix) => {
          const key = msg.staticAccountKeys[ix.programIdIndex]?.toString();
          return (
            key === "ComputeBudget111111111111111111111111111111" ||
            (key === "11111111111111111111111111111111" &&
              ix.data.length === 12 &&
              Buffer.from(ix.data).readUInt32LE(0) === 2 &&
              ix.accountKeyIndexes.length === 2)
          );
        })
      )
        return [];
      let [signature, fee, , acc] = data.tx[index],
        accounts = acc.map(([k, ...rest]) => [data.keys[k], ...rest]);
      if (
        accounts.some(
          ([k, w]) =>
            !w &&
            ![
              "11111111111111111111111111111111",
              "ComputeBudget111111111111111111111111111111",
            ].includes(k),
        )
      )
        return [];
      return [{ index, signature, slot, wire: transaction[0], accounts, fee }];
    })
    .slice(0, 64);
}
function rounds(tasks, count) {
  let rows = [],
    locks = new Map();
  for (let task of tasks) {
    let at = 0;
    for (let [k, w] of task.accounts) {
      let l = locks.get(k);
      if (l) at = Math.max(at, w ? l.read : l.write);
    }
    while (rows[at]?.length >= count) at++;
    (rows[at] ??= []).push(task);
    for (let [k, w] of task.accounts) {
      let old = locks.get(k) || { read: 0, write: 0 };
      locks.set(k, {
        read: Math.max(at + 1, old.read),
        write: w ? at + 1 : old.write,
      });
    }
  }
  return rows;
}
async function batch(tasks, count) {
  let workers = Array.from({ length: count }, () => worker()),
    start = performance.now(),
    results = [],
    rows = rounds(tasks, count);
  try {
    for (let [round, group] of rows.entries()) {
      let out = await Promise.all(
        group.map(async (t, i) => {
          let t0 = performance.now(),
            record = {
              index: t.index,
              signature: t.signature,
              round: round + 1,
              lane: i + 1,
              host: process.env.VERCEL ? "Vercel" : "Local",
              start: t0 - start,
            };
          try {
            let x = await workers[i].run(t),
              expected = t.accounts.filter((a) => a[1]).map((a) => a[3]);
            if (
              x.signature !== t.signature ||
              x.fee !== t.fee ||
              !x.restored ||
              !x.reexecuted ||
              JSON.stringify(expected) !== JSON.stringify(x.post) ||
              !Number.isSafeInteger(x.cu)
            )
              throw Error();
            return {
              ...record,
              ok: true,
              cu: x.cu,
              fee: x.fee,
              post: x.post,
              us: x.micros,
              elapsed: performance.now() - t0,
            };
          } catch {
            return { ...record, ok: false, elapsed: performance.now() - t0 };
          }
        }),
      );
      results.push(...out);
    }
    return {
      slot: tasks[0].slot,
      elapsed: performance.now() - start,
      count,
      rounds: rows.length,
      results,
      tasks,
    };
  } finally {
    workers.forEach((w) => w.close());
  }
}
let running = false;
async function serve(req, res) {
  function send(code, data) {
    res
      .writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      })
      .end(JSON.stringify(data));
  }
  if (req.method !== "POST") return send(403, { error: "Local requests only" });
  if (running) return send(409, { error: "A batch is already running." });
  running = true;
  try {
    let url = new URL(req.url, "http://localhost"),
      source = url.searchParams.get("source"),
      n = Number(url.searchParams.get("workers"));
    if (
      ![1, 2, 4, 8].includes(n) ||
      !/^(recorded|latest|[1-9]\d{0,9})$/.test(source)
    )
      return send(400, { error: "Invalid batch" });
    let tasks =
      source === "recorded"
        ? fixtures
        : await capture(source === "latest" ? 0 : Number(source));
    if (!tasks.length)
      return send(422, {
        error:
          "No supported System transfers in this slot. Choose another slot.",
      });
    send(200, await batch(tasks, n));
  } catch {
    send(503, {
      error:
        "Could not load a verified block or start the runtime. Retry or select the recorded block.",
    });
  } finally {
    running = false;
  }
}
module.exports = { serve, batch, capture, rounds };
