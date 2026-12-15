consumer.market = () => {
  headline(
    "COMPUTE LABS / SOLANA MAINNET",
    "Compute marketplace",
    '<a href="#network">Worker network</a><a class="primary" href="/join" target="_blank" rel="noopener">Offer compute</a>',
  );
  const root = el("lab");
  root.innerHTML = `<p class="hint">Invite workers through the Worker network. Your private room and order access are tied to this browser. Every task covers 256 inputs and 10,000 gates per input. Only outputs that pass the independent inverse check earn SOL.</p>
 <div id="marketStats"></div>
 <div class="panel"><div class="bar wrap"><h3>Available workers</h3><button id="loadOffers">Refresh offers</button></div><p class="hint">Choose up to four sessions. Verify the payout addresses with their owners before hiring. Addresses are self-reported.</p><div id="offers"></div>
 <div class="row wrap terms"><label>Seed <input type="number" id="mSeed" min="0" max="65535" value="${track.seed}"></label><label>First input <input id="mFirst" type="number" min="0" max="65535" value="${track.initial}"></label><label>Inputs <select id="mCount"><option value="4096">4,096</option><option value="16384">16,384</option><option value="65536">65,536</option></select></label></div>
 <div class="bar wrap"><strong id="cap"></strong><button class="primary" id="hire">Start paid sweep</button></div><p class="hint">Pay after computation with Phantom. No escrow or automatic charges. The cap uses the highest selected rate and excludes the Solana network fee. Cancelling keeps verified work payable.</p></div>
 <p role="alert" id="marketNotice"></p><div id="marketActive"></div>
 <div class="panel"><div class="bar wrap"><h3>Orders & payouts</h3><span class="mono">SOL / MAINNET</span></div><p class="hint">One wallet approval pays all providers for an order. A public memo includes the order ID and result digest or cancellation status.</p><div id="orders"></div></div>
 <dialog id="quote"><h3>Review SOL payout</h3><div id="details"></div><div class="row wrap"><button id="dismiss">Cancel</button><button class="primary" id="approve">Sign in Phantom</button></div></dialog>`;
  let offers = [],
    busy = false,
    review,
    last = "";
  const sol = (n) => Number((n / 1e9).toFixed(9)) + " SOL";
  const api = async (path, data = {}) => {
    const r = await fetch("/net/" + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Epoch-Room": localStorage.epochRoom,
      },
      body: JSON.stringify(data),
    });
    const x = await r.json();
    if (!r.ok) throw Error(x.error || "Request failed");
    return x;
  };
  const selected = () => offers.filter((o) => el(o.offer)?.checked);
  const cap = () =>
    (Math.max(0, ...selected().map((o) => o.rate)) *
      Number(el("mCount").value)) /
    256;
  function price() {
    el("cap").textContent = "Maximum · " + sol(cap());
    el("hire").disabled = !selected().length || selected().length > 4;
  }
  function list(workers) {
    const old = selected().map((o) => o.offer);
    offers = workers.filter((p) => p.offer);
    el("offers").innerHTML =
      offers
        .map(
          (p) =>
            `<label class="provider"><input type="checkbox" id="${p.offer}" ${old.includes(p.offer) ? "checked" : ""}><span>${p.name}<br><code>${p.wallet}</code></span><strong>${sol(p.rate)} / task</strong></label>`,
        )
        .join("") ||
      '<p>No paid workers online. Open <a href="/join" target="_blank" rel="noopener">Offer compute</a> and select Paid, or invite a provider through the <a href="#network">worker network</a>.</p>';
    price();
  }
  const shares = (o) =>
    o.shares
      .map(
        (p) =>
          `<div class="bar wrap"><code>${p.wallet}</code><span>${p.tasks} tasks · ${sol(p.amount)}</span></div>`,
      )
      .join("");
  async function refresh(force = false) {
    const [s, { orders }] = await Promise.all([api("status"), api("market")]);
    if (!root.isConnected) return;
    const key = s.workers.map((p) => p.offer).join();
    if (force || key !== last) {
      list(s.workers);
      last = key;
    }
    el("marketStats").innerHTML = stats([
      ["Paid workers online", offers.length],
      [
        "Verified tasks",
        fmt(
          orders.reduce(
            (n, o) => n + o.shares.reduce((m, p) => m + p.tasks, 0),
            0,
          ),
        ),
      ],
      [
        "Outstanding",
        sol(orders.reduce((n, o) => n + (o.state === "paid" ? 0 : o.total), 0)),
      ],
      [
        "Finalized",
        sol(orders.reduce((n, o) => n + (o.state === "paid" ? o.total : 0), 0)),
      ],
    ]);
    const active = s.job && !s.job.finished;
    el("marketActive").innerHTML = active
      ? '<div class="bar wrap"><strong>Running · ' +
        s.job.parts.filter((x) => x.done).length +
        " / " +
        s.job.parts.length +
        ' tasks</strong><a href="#network">View progress or cancel</a></div>'
      : "";
    const html =
      orders
        .map(
          (
            o,
          ) => `<section class="order"><div class="bar wrap"><strong>${sol(o.total)} · ${o.state === "paid" ? "Paid" : o.state === "pending" ? "Pending finality" : o.state + " · unpaid"}</strong><span class="mono">${new Date(o.created).toLocaleString()}</span></div><p class="hint">${o.id.slice(0, 10)} · Seed ${o.terms.seed} · ${fmt(o.terms.count)} inputs · Cap ${sol(o.terms.cap)}</p>${shares(o)}
 <div class="row wrap">${o.signature ? '<a target="_blank" rel="noopener" href="https://explorer.solana.com/tx/' + o.signature + '">View transaction</a>' : ""}
 ${o.total && ["complete", "cancelled", "interrupted", "failed"].includes(o.state) ? '<button data-action="prepare" data-id="' + o.id + '">Review payout</button>' : ""}
 ${o.state === "pending" ? '<button data-action="retry" data-id="' + o.id + '">Check & retry signed payment</button>' : ""}
 ${o.state === "expired" ? '<span>Expired. Check the transaction before retrying.</span><button data-action="check" data-id="' + o.id + '">Recheck mainnet</button>' : ""}</div></section>`,
        )
        .join("") ||
      '<p class="hint">Your first paid sweep will appear here.</p>';
    if (html !== el("orders").innerHTML) el("orders").innerHTML = html;
  }
  async function act(fn) {
    if (busy) return;
    busy = true;
    const msg = el("marketNotice");
    msg.textContent = "Working…";
    try {
      await fn();
      msg.textContent = "";
    } catch (e) {
      msg.textContent = e.message;
    } finally {
      busy = false;
      if (root.isConnected)
        refresh().catch((e) => (msg.textContent = e.message));
    }
  }
  el("offers").onchange = el("mCount").onchange = price;
  el("loadOffers").onclick = () => act(() => refresh(true));
  el("hire").onclick = () =>
    act(() =>
      api("start", {
        seed: el("mSeed").valueAsNumber,
        start: el("mFirst").valueAsNumber,
        count: +el("mCount").value,
        offers: selected().map((p) => p.offer),
        cap: cap(),
      }),
    );
  el("orders").onclick = (e) => {
    const { action, id } = e.target.dataset;
    if (!action) return;
    act(async () => {
      if (action !== "prepare")
        return api("check", { id, retry: action === "retry" });
      const w = window.phantom?.solana;
      if (!w?.isPhantom) throw Error("Open in a browser with Phantom.");
      if (!window.solanaWeb3)
        await new Promise((ok, no) => {
          const s = document.createElement("script");
          s.src = "/sol.js";
          s.onload = ok;
          s.onerror = () => no(Error("Wallet library unavailable"));
          document.head.append(s);
        });
      const payer = (await w.connect()).publicKey.toString();
      const q = await api("prepare", { id, payer });
      if (!root.isConnected) return;
      const { Transaction } = window.solanaWeb3;
      const tx = Transaction.from(
        Uint8Array.from(atob(q.wire), (c) => c.charCodeAt(0)),
      );
      if (
        tx.feePayer.toString() !== payer ||
        tx.instructions.length !== q.order.shares.length + 1
      )
        throw Error("Invalid payout");
      q.order.shares.forEach((share, i) => {
        const ix = tx.instructions[i],
          buf = new DataView(Uint8Array.from(ix.data).buffer);
        if (
          ix.programId.toString() !== "11111111111111111111111111111111" ||
          ix.keys.length !== 2 ||
          ix.keys[0].pubkey.toString() !== payer ||
          ix.keys[1].pubkey.toString() !== share.wallet ||
          buf.byteLength !== 12 ||
          buf.getUint32(0, true) !== 2 ||
          buf.getBigUint64(4, true) !== BigInt(share.amount)
        )
          throw Error("Transfer mismatch");
      });
      const memo = tx.instructions.at(-1);
      if (
        memo.programId.toString() !==
          "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr" ||
        memo.keys.length ||
        new TextDecoder().decode(memo.data) !==
          "Epoch Machine / " + id + " / " + (q.order.digest || q.order.state)
      )
        throw Error("Memo mismatch");
      review = { w, tx, id, payer };
      el("details").innerHTML =
        "<p>Solana mainnet · From <code>" +
        payer +
        "</code></p>" +
        shares(q.order) +
        "<p>Network fee · " +
        sol(q.fee) +
        "</p><h3>Total · " +
        sol(q.order.total + q.fee) +
        "</h3>";
      el("quote").showModal();
    });
  };
  el("dismiss").onclick = () => el("quote").close();
  el("approve").onclick = () =>
    act(async () => {
      const { w, tx, id, payer } = review;
      el("quote").close();
      if (w.publicKey?.toString() !== payer)
        throw Error("Wallet changed. Review again.");
      const signed = await w.signTransaction(tx);
      if (!root.isConnected) return;
      await api("submit", {
        id,
        wire: btoa(String.fromCharCode(...signed.serialize())),
      });
    });
  refresh(true).catch((e) => (el("marketNotice").textContent = e.message));
  let tick = 0;
  labTimer = setInterval(async () => {
    if (busy || !root.isConnected) return;
    try {
      if (++tick % 6 === 0) {
        const btn = root.querySelector('[data-action="retry"]');
        if (btn) await api("check", { id: btn.dataset.id });
      }
      await refresh();
    } catch (e) {
      if (root.isConnected) el("marketNotice").textContent = e.message;
    }
  }, 3500);
};
