consumer.flywheel = async () => {
  headline(
    "SOLANA MAINNET / $EPOCH",
    "Compute flywheel",
    '<a href="#market">Compute marketplace</a><button id="epConnect">Connect Phantom</button>',
  );
  const root = el("lab");
  let w,
    plan,
    data,
    orders = [],
    busy = false;
  const number = (n) =>
    n == null
      ? "Pending"
      : (n / 1e6).toLocaleString("en-US", { maximumFractionDigits: 6 });
  const sol = (n) => (n / 1e9).toFixed(3) + " SOL";
  const link = (kind, id) =>
    '<a target="_blank" rel="noopener" href="https://explorer.solana.com/' +
    kind +
    "/" +
    esc(id) +
    '">' +
    short(esc(id)) +
    "</a>";
  async function json(r) {
    const x = await r.json();
    if (!r.ok) throw Error(x.error || "Unavailable");
    return x;
  }
  async function market(d = {}) {
    const init = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(d),
    };
    if (typeof roomFetch === "function")
      return json(await roomFetch("/net/market", init));
    init.headers["X-Epoch-Room"] = localStorage.epochRoom;
    return json(await fetch("/net/market", init));
  }
  root.innerHTML =
    '<p role="status" id="epMessage">Checking finalized Solana accounts…</p><div id="epBody"></div>';
  const msg = el("epMessage"),
    body = el("epBody"),
    connect = el("epConnect");
  async function act(f) {
    if (busy) return;
    busy = true;
    try {
      msg.textContent = "Checking mainnet…";
      await f();
    } catch (e) {
      msg.textContent = e.message;
      msg.scrollIntoView({ block: "nearest" });
    } finally {
      busy = false;
    }
  }
  async function refresh() {
    data = await json(
      await fetch("/api/epoch" + (w ? "?wallet=" + w : ""), {
        cache: "no-store",
      }),
    );
    if (!root.isConnected) return;
    const {
      supply,
      locked,
      staked,
      position,
      ready,
      price,
      receipts: r,
      treasury,
    } = data;
    const sum = r?.reduce((s, x) => s + x.price, 0) || 0;
    const active = position.unlock ? 0 : position.amount;
    const tier = [1e11, 5e11, 1e12].filter((t) => active >= t).length;
    const names = ["Observer", "Operator", "Architect", "Validator"];
    body.innerHTML = `<div class="panel epSummary"><div class="bar wrap"><h3>Premium replay</h3><span class="mono">01 BATCH / ${sol(price)}</span></div>
<div class="epSplit"><div>50%<br><small>Buyback</small></div><div>30%<br><small>Workers</small></div><div>20%<br><small>Treasury</small></div></div>
<p class="hint">After a paid sweep settles, replay it in your browser. If every output matches the original digest, you can publish the digest and pay for a premium receipt. This is an optional separate purchase. Original worker rates stay unchanged.</p>
<p class="hint">One transaction buys $EPOCH with 0.005 SOL on Raydium, burns the quoted minimum, pays 0.003 SOL by verified task count and sends 0.002 SOL to ${link("address", treasury)}. Any output above the burn amount stays in your wallet. Network fees and account rent are extra.</p>
<div id="epOrders"><button id="epLoad">Find settled sweeps</button></div><p id="epProgress" role="status"></p></div>
<div class="bar wrap"><h3>Finalized activity</h3><button id="epRefresh">Refresh</button></div>
<p class="hint">Matching receipts from the latest 20 transactions at the batch marker. These figures exclude unrelated trading fees.</p>
${stats([
  ["Premium revenue", sol(sum)],
  ["Buybacks", sol(sum / 2)],
  ["Burned · $EPOCH", number(r?.reduce((n, x) => n + x.burn, 0))],
  ["Worker bonuses", sol(sum * 0.3)],
])}
${r?.length ? r.map((x) => "<p>" + link("tx", x.signature) + " · " + number(x.burn) + " $EPOCH burned · " + x.workers + " worker wallets</p>").join("") : '<p class="hint">No verified premium receipts in this window.</p>'}
<section class="panel"><div class="bar wrap"><h3>Stake to compute</h3><span class="mono">${ready ? "MAINNET" : "PROGRAM DEPLOYMENT PENDING"}</span></div>
${stats([
  ["Supply · $EPOCH", number(supply)],
  ["Active stake", number(staked)],
  [
    "Locked incl. cooldown",
    locked == null
      ? "Pending"
      : number(locked) + " · " + ((100 * locked) / supply).toFixed(3) + "%",
  ],
  ["Your tier", names[tier]],
])}
<p class="hint">Observer runs one replay at a time. Operator unlocks up to 4 sweeps at 100,000 $EPOCH. Architect unlocks 12 sweeps and 4 parallel lanes at 500,000. Validator unlocks 24 sweeps and 8 lanes at 1 million.</p>
<p class="hint">Requesting unstake ends access immediately. Withdraw the full balance after seven days. No yield is promised.</p>
${!ready ? "<p>Deposits are closed until the cooldown program is deployed.</p>" : !w ? "<p>Connect Phantom to manage stake.</p>" : `<p>Position · ${number(position.amount)} $EPOCH</p>` + (position.unlock ? `<button id="withdraw" ${Date.now() < position.unlock * 1000 ? "disabled" : ""}>Withdraw from ${new Date(position.unlock * 1000).toUTCString()}</button>` : `<div class="row wrap"><input id="epAmount" type="number" value="100000" min="1" max="1000000000" aria-label="Whole EPOCH"><button id="deposit">Stake $EPOCH</button>${position.amount ? '<button id="cool">Request unstake</button>' : ""}</div>`)}
<p class="hint">Mint · ${link("address", "jKWEfMXTr4qiahvgk269nd9TiJajgYoPyBPpEFftime")}</p></section>`;
    msg.textContent = "";
    el("epRefresh").onclick = () => act(refresh);
    el("epLoad").onclick = () =>
      act(async () => {
        const all = (await market()).orders;
        orders = all
          .filter((o) => o.state === "paid" && o.digest)
          .slice(0, [1, 4, 12, 24][tier]);
        msg.textContent = "";
        el("epOrders").innerHTML = orders.length
          ? '<button id="epRun">Replay ' +
            orders.length +
            " settled sweep(s)</button>"
          : '<p>No complete paid sweeps in this browser. <a href="#market">Open marketplace</a></p>';
        if (orders.length)
          el("epRun").onclick = () =>
            act(async () => {
              msg.textContent = "";
              const progress = el("epProgress");
              el("epOrders").replaceChildren();
              for (const o of orders) {
                const values = [],
                  { seed, start, count } = o.terms;
                let i = 0;
                async function lane() {
                  const worker = new Worker("/sweep-worker.js");
                  try {
                    while (i < count / 256) {
                      const j = i++;
                      values[j] = await new Promise((resolve, reject) => {
                        worker.onmessage = (e) =>
                          e.data.error
                            ? reject(Error("Sweep failed"))
                            : resolve(e.data.values);
                        worker.onerror = () =>
                          reject(Error("Worker unavailable"));
                        worker.postMessage({
                          seed,
                          start: (start + 256 * j) & 65535,
                          len: 256,
                          steps: 10000,
                        });
                      });
                      progress.textContent =
                        "Replaying " +
                        short(o.id) +
                        " · " +
                        values.filter(Boolean).length +
                        " / " +
                        count / 256;
                    }
                  } finally {
                    worker.terminate();
                  }
                }
                await Promise.all(
                  Array.from({ length: [1, 1, 4, 8][tier] }, lane),
                );
                const hash = Array.from(
                  new Uint8Array(
                    await crypto.subtle.digest(
                      "SHA-256",
                      new TextEncoder().encode(
                        JSON.stringify([seed, start, 10000, values]),
                      ),
                    ),
                  ),
                  (b) => b.toString(16).padStart(2, "0"),
                ).join("");
                if (hash !== o.digest)
                  throw Error("Replay mismatch. No payment requested.");
                const row = document.createElement("p");
                row.textContent =
                  short(o.id) + " · digest matched · " + short(hash) + " ";
                if (o.shares.length > 2)
                  row.append(
                    "Premium receipts support up to two worker wallets.",
                  );
                else if (
                  r.some((x) => x.digest === hash) ||
                  localStorage["epochReceipt:" + o.id]
                )
                  row.append("Receipt already recorded or submitted.");
                else {
                  const button = document.createElement("button");
                  button.textContent = "Review " + sol(price) + " receipt";
                  button.onclick = () => act(() => buy(o, button));
                  row.append(button);
                }
                el("epOrders").append(row);
              }
              progress.textContent = "Replay complete.";
            });
      });
    for (const [name, op] of [
      ["deposit", 0],
      ["cool", 1],
      ["withdraw", 2],
    ])
      if (el(name))
        el(name).onclick = () =>
          act(async () => {
            const n = op ? 0 : el("epAmount").valueAsNumber;
            if (!op && (!Number.isInteger(n) || n <= 0 || n > 1e9))
              throw Error("Enter a whole token amount.");
            const tx = plan.stake(w, op, n * 1e6);
            tx.feePayer = w;
            tx.recentBlockhash = (
              await json(await fetch("/api/epoch?block=1"))
            ).blockhash;
            if (
              !confirm(
                [
                  "Stake " + n + " $EPOCH",
                  "Start the seven-day cooldown for all staked tokens",
                  "Withdraw the unlocked position",
                ][op] + " on Solana mainnet?",
              )
            ) {
              msg.textContent = "Cancelled";
              return;
            }
            await send(tx);
          });
  }
  async function wallet() {
    if (!window.phantom?.solana)
      throw Error("Open in Phantom or install the Phantom extension.");
    if (!window.solanaWeb3)
      await new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = "/sol.js";
        s.onload = ok;
        s.onerror = () => no(Error("Wallet tools unavailable"));
        document.head.append(s);
      });
    plan = epochPlan(window.solanaWeb3);
    w = new solanaWeb3.PublicKey(
      (await window.phantom.solana.connect()).publicKey.toString(),
    );
    connect.textContent = short(String(w)) + " · Disconnect";
  }
  async function send(tx, id) {
    const provider = window.phantom.solana;
    if (String(provider.publicKey) !== String(w))
      throw Error("Reconnect your wallet.");
    const { signature } = await provider.signAndSendTransaction(tx);
    if (id) localStorage["epochReceipt:" + id] = signature;
    msg.innerHTML =
      "Submitted · " + link("tx", signature) + " · Refresh after finalization.";
    msg.scrollIntoView({ block: "nearest" });
  }
  async function buy(o, button) {
    if (!w) await wallet();
    if (localStorage["epochReceipt:" + o.id])
      throw Error("Already submitted. Check wallet history.");
    const q = await market({ premium: o.id, payer: String(w) });
    if (
      q.price !== 10000000 ||
      q.treasury !== "Co5HfyUzagBhqBabLDshJUyyGudDTds2MKoTAYHCFGvR"
    )
      throw Error("Unexpected terms");
    q.order = { digest: o.digest, shares: o.shares };
    const tx = plan.payment(w, q);
    tx.feePayer = w;
    tx.recentBlockhash = q.blockhash;
    const alphabet =
      "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
    let n = 0n;
    for (const c of q.signature) n = n * 58n + BigInt(alphabet.indexOf(c));
    const sig = new Uint8Array(64);
    for (let i = 63; i >= 0; i--) {
      sig[i] = Number(n & 255n);
      n >>= 8n;
    }
    tx.addSignature(new solanaWeb3.PublicKey(q.temp), sig);
    if (!tx.verifySignatures(false)) throw Error("Quote signature mismatch.");
    if (
      !confirm(
        "Premium receipt · Solana mainnet\n0.01 SOL plus fees and possible token account rent.\nBuyback 0.005 SOL · burn " +
          number(q.burn) +
          " $EPOCH\n" +
          plan
            .split(o, q.price, q.treasury)
            .map(([a, v]) => a + " · " + v / 1e9 + " SOL")
            .join("\n") +
          "\nDigest " +
          o.digest,
      )
    ) {
      msg.textContent = "Cancelled";
      return;
    }
    await send(tx, o.id);
    button.disabled = true;
  }
  connect.onclick = () =>
    act(async () => {
      if (w) {
        await window.phantom.solana.disconnect();
        w = null;
        connect.textContent = "Connect Phantom";
      } else await wallet();
      await refresh();
    });
  await act(refresh);
};
