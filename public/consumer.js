const SOL = "So11111111111111111111111111111111111111112",
  USD = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  sampleMint = "krBNmCgWwbp679ppanisgdbnDTLWZLJ68uEoB2ifLop",
  sampleWallet = "DebXYMH8qdcLXpjAAx9Gna2pbTGDNAaEB9mg8UbxgnDy",
  sampleTx =
    "64PzVaam4srMMALQAAYqptRVEQVVLJt6EZVYdM2yfaLHeeBjf8wetMfJD217c8xU7hoKw8HhrPtBHBzRf3q6o4Gz";
const addr = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/,
  signature = /^[1-9A-HJ-NP-Za-km-z]{80,90}$/;
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const date = (s) =>
    new Date(s * 1000).toLocaleString("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
    }),
  money = (x) =>
    Number.isFinite(x)
      ? "$" +
        x.toLocaleString("en-US", { maximumFractionDigits: x < 0.01 ? 9 : 2 })
      : "Unavailable";
function units(x, d = 9) {
  let b = BigInt(x),
    v = String(b < 0n ? -b : b).padStart(d + 1, "0");
  return (
    (b < 0n ? "−" : "") +
    (d ? v.slice(0, -d) + "." + v.slice(-d) : v)
      .replace(/(\.\d*?)0+$/, "$1")
      .replace(/\.$/, "")
  );
}
function tok(k) {
  return k === SOL ? "WSOL" : k === USD ? "USDC" : short(k);
}
const link = (k, mode = "wallet") =>
  '<a href="#' +
  mode +
  "/" +
  k +
  '" title="' +
  k +
  '">' +
  (mode === "token" ? tok(k) : short(k)) +
  "</a>";
const ext = (k, type = "address") =>
  '<a href="https://explorer.solana.com/' +
  type +
  "/" +
  k +
  '" rel="noopener" target="_blank">' +
  short(k) +
  "</a>";
function table(cols, rows) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    cols.map((c) => "<th>" + c + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((c) => "<td>" + c + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table></div>"
  );
}
async function api(method, id, cursor = "", end = 0) {
  let r = await fetch(
      "/api/" + method + "?" + new URLSearchParams({ id, cursor, end }),
    ),
    x = await r.json();
  if (!r.ok) throw Error(x.error);
  return x;
}
const consumer = {
  wallet: (id) =>
    screen("Wallet history", "wallet", id, sampleWallet, walletHistory),
  token: (id) => screen("Token Replay", "token", id, sampleMint, tokenHistory),
  dna: (id) => screen("Transaction DNA", "dna", id, sampleTx, transaction),
  capsules,
  whatif: scenarios,
  labs: directory,
};
const descriptions = {
  wallet:
    "Rewind SOL and token balances through finalized activity. Choose a date within the loaded history.",
  token:
    "Trace early activity, follow trading in a selected pool and see which accounts hold the most today.",
  dna: "Replay the instruction sequence and compare the actual account balances before and after a transaction.",
};
el("exampleWallet").href = "#wallet/" + sampleWallet;
el("exampleToken").href = "#token/" + sampleMint;
el("travel").onsubmit = async (e) => {
  e.preventDefault();
  let id = e.target.querySelector("input").value.trim(),
    msg = el("lookupStatus");
  msg.textContent = "";
  if (signature.test(id)) return (location.hash = "dna/" + id);
  if (/^\d{1,10}$/.test(id)) return (location.hash = "slot/" + id);
  if (!addr.test(id))
    return (msg.textContent =
      "Enter a public Solana address, signature or slot number.");
  msg.textContent = "Checking mainnet…";
  try {
    let x = await api("lookup", id);
    if (!page || page === "explore")
      location.hash = (x.mint ? "token/" : "wallet/") + id;
    msg.textContent = "";
  } catch {
    msg.textContent =
      "Could not identify this address. Choose Wallet or Token Replay above.";
  }
};
function directory() {
  headline("EPOCH MACHINE / ENGINEERING", "Compute Labs");
  el("lab").innerHTML =
    '<div class="labs">' +
    [
      [
        "market",
        "Compute marketplace",
        "Hire workers or earn SOL for verified tasks.",
      ],
      [
        "network",
        "Worker network",
        "Share CPU time and verify reversible batches.",
      ],
      [
        "entropy",
        "Compute Entropy Lab",
        "Flip one input bit, map its influence and verify recovery.",
      ],
      [
        "circuit",
        "Circuit Lab",
        "Design an 8-bit circuit and verify all 256 inputs.",
      ],
      [
        "slot",
        "Slot Lab",
        "Execute signed transfers, restore checkpoints and verify fees.",
      ],
      [
        "machine",
        "Time Machine",
        "Run 10,000 reversible gates and recover your original input.",
      ],
      [
        "branches",
        "Timelines",
        "Flip a bit and compare branches side by side.",
      ],
      ["debug", "Fault debugger", "Isolate the first divergent state."],
      [
        "bench",
        "Memory benchmark",
        "Compare reverse execution against stored snapshots.",
      ],
      [
        "proof",
        "Receipts",
        "Verify a local trace and publish its digest on Solana.",
      ],
    ]
      .map(
        ([k, n, d], i) =>
          '<a href="#' +
          k +
          '"><span>0' +
          (i + 1) +
          "</span><h3>" +
          n +
          "</h3>" +
          d +
          "</a>",
      )
      .join("") +
    "</div>";
}
function searchForm(id, placeholder = "Wallet address") {
  return (
    '<form class="search" id="query"><input aria-label="' +
    placeholder +
    '" required placeholder="' +
    placeholder +
    '" value="' +
    esc(id) +
    '" autocomplete="off"><button class="primary">Explore</button></form>'
  );
}
async function screen(title, mode, id, sample, fn) {
  headline(
    "SOLANA / FINALIZED",
    title,
    '<a href="#' + mode + "/" + sample + '">Open example</a>',
  );
  let lab = el("lab"),
    ok = mode === "dna" ? signature : addr;
  lab.innerHTML =
    '<p class="hint">' +
    descriptions[mode] +
    "</p>" +
    searchForm(
      ok.test(id) ? id : "",
      mode === "dna"
        ? "Transaction signature"
        : mode === "token"
          ? "Token mint"
          : "Wallet address",
    ) +
    '<div id="view"></div>';
  el("query").onsubmit = (e) => {
    e.preventDefault();
    let k = e.target.querySelector("input").value.trim();
    if (!ok.test(k)) return (el("view").textContent = "Check your input.");
    if (id === k) route();
    else location.hash = mode + "/" + k;
  };
  if (!id) return;
  let view = el("view");
  if (!ok.test(id)) return (view.textContent = "Invalid address or signature.");
  view.textContent = "Reading finalized mainnet history…";
  try {
    await fn(id, view);
  } catch (e) {
    view.textContent = e.message;
  }
}
function playback(length, render, initial = length) {
  let bar = el("transport");
  bar.innerHTML =
    '<div class="bar"><div class="row wrap"><button id="reverseTx">Rewind</button><button id="forwardTx">Play</button><button id="pauseTx">Pause</button><select aria-label="Playback speed" id="rate"><option>1</option><option>5</option><option>20</option><option>100</option></select> steps/s</div><span class="mono" id="tick"></span></div><input type="range" aria-label="History position" min="0" max="' +
    length +
    '" value="' +
    initial +
    '">';
  let s = bar.querySelector("input"),
    stop = () => clearInterval(labTimer),
    go = (n) => {
      s.value = n;
      el("tick").textContent = s.value + " / " + length;
      render(+s.value);
    };
  function start(d) {
    stop();
    if (+s.value === (d > 0 ? length : 0)) go(d > 0 ? 0 : length);
    labTimer = setInterval(
      () => {
        go(+s.value + d);
        if (+s.value === 0 || +s.value === length) stop();
      },
      1000 / +el("rate").value,
    );
  }
  el("reverseTx").onclick = () => start(-1);
  el("forwardTx").onclick = () => start(1);
  el("pauseTx").onclick = el("rate").onchange = stop;
  s.oninput = () => {
    stop();
    go(+s.value);
  };
  go(initial);
  return (n) => {
    stop();
    go(n);
  };
}
function plot(list) {
  if (list.length < 2) return "";
  let min = Math.min(...list),
    max = Math.max(...list),
    y = (v) => 104 - (94 * (v - min)) / (max - min || 1),
    pts = list
      .map((v, i) => (i * 1000) / (list.length - 1) + "," + y(v))
      .join(" ");
  return (
    '<svg class="trend" viewBox="0 0 1000 112" preserveAspectRatio="none"><polygon points="0,112 ' +
    pts +
    ' 1000,112" fill="#ff590c14"/><polyline points="' +
    pts +
    '" fill="none" stroke="#ea5116" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>'
  );
}
function timelineRows(rows) {
  return table(
    ["Time", "Event", "Fee payer", "Transaction"],
    rows.map((x) => [
      date(x.time),
      esc(x.failed ? "Failed" : x.labels[0] || "Account update"),
      link(x.owner),
      link(x.sig, "dna"),
    ]),
  );
}
async function transaction(id, view) {
  let t = await api("tx", id);
  if (!view.isConnected) return;
  view.innerHTML =
    stats([
      ["Status", t.failed ? "Failed" : "Finalized"],
      ["Fee · lamports", fmt(t.fee)],
      [
        "Priority · lamports",
        t.priority === null ? "Unknown" : fmt(Number(t.priority)),
      ],
      ["Compute units", fmt(t.units || 0)],
    ]) +
    '<div class="bar meta">' +
    date(t.time) +
    " · " +
    ext(id, "tx") +
    '<a href="#slot/' +
    t.slot +
    '">Open slot ' +
    t.slot +
    '</a></div><h3>Instruction playback</h3><div id="transport"></div><div id="ix"></div><p class="hint">Outer instructions and recorded inner calls in order. Balance changes are transaction totals. Failed transactions may include unexecuted instructions.</p><h3>SOL changes · including fees and rent</h3>' +
    table(
      ["Account", "Before", "After", "Net SOL"],
      t.balances.map((x) => [
        link(x.key),
        units(x.before),
        units(x.after),
        units(BigInt(x.after) - BigInt(x.before)),
      ]),
    ) +
    "<h3>Token changes</h3>" +
    table(
      ["Owner", "Mint", "Net units"],
      t.deltas.map((x) => [
        link(x.owner),
        link(x.mint, "token"),
        units(x.delta, x.dec),
      ]),
    );
  playback(
    t.steps.length,
    (n) => {
      let x = t.steps[n - 1];
      el("ix").innerHTML = x
        ? '<div class="event">' +
          (x.inner ? "Inner call" : "Instruction") +
          " · " +
          esc(x.program) +
          "<h3>" +
          esc(x.name) +
          "</h3><pre>" +
          esc(
            x.info
              ? JSON.stringify(x.info, null, 2)
              : "Raw program call · no parsed fields",
          ) +
          "</pre></div>"
        : "Before execution";
    },
    1,
  );
}
function holdings(s, prices = {}) {
  let list = Object.entries(s.tokens).filter(([, t]) => BigInt(t.raw) !== 0n);
  let data = [
    ["SOL", units(s.sol), money((Number(s.sol) * prices[SOL]) / 1e9)],
    ...list.map(([k, t]) => [
      link(k, "token"),
      units(t.raw, t.dec),
      money((Number(t.raw) * prices[k]) / 10 ** t.dec),
    ]),
  ];
  return table(["Asset", "Balance", "Latest price value · USD"], data);
}
async function walletHistory(id, view) {
  let [s, h] = await Promise.all([api("snapshot", id), api("wallet", id)]);
  if (!view.isConnected) return;
  let rows = h.rows.filter((t) => t.slot <= Math.max(...s.slots)),
    cursor = h.cursor,
    prices = {},
    selected = 0,
    state,
    version = 0;
  function build(before = 0) {
    clearInterval(labTimer);
    version++;
    const data = rows.slice().reverse(),
      n = data.length;
    view.innerHTML =
      '<div class="bar meta">' +
      ext(id) +
      '<a href="#capsules/' +
      id +
      '">Create time capsule</a></div><div id="balance"></div><div id="curve"></div><div id="transport"></div><div class="row wrap"><label>Jump to <input type="datetime-local" id="when"></label><button id="jump">Rewind to date</button><button id="older" ' +
      (!cursor ? "disabled" : "") +
      '>Load older</button><button id="valueAt">Value at this point</button><button id="exportState">Save snapshot</button></div><div id="warn" role="status"></div><p class="hint">Based on the current wallet and ' +
      n +
      " indexed transactions. " +
      (n
        ? date(data[0].time) + " to " + date(s.time / 1000)
        : "No transactions loaded") +
      '. Prices use current quotes for up to 10 mints. Historical balances are estimates. Index gaps, unmatched slots, staking rewards and closed accounts can affect results.</p><div id="historic"></div><div id="positions"></div><div id="event"></div><div id="ledger"></div><h3>Activity · select a transaction to inspect</h3>' +
      timelineRows(rows);
    let points = [Number(s.sol) / 1e9];
    for (let x of rows) points.push(points.at(-1) - Number(x.sol) / 1e9);
    el("curve").innerHTML =
      '<span class="mono">SOL BALANCE · TRANSACTION ORDER</span>' +
      plot(points.reverse()).replace(
        "</svg>",
        '<line x1="0" x2="0" y1="0" y2="112" stroke="#161617" stroke-width="2"/></svg>',
      );
    el("ledger").innerHTML = tradeBook(data, prices);
    let go = playback(
      n,
      (i) => {
        el("historic").replaceChildren();
        selected = n - i;
        state = structuredClone(s);
        for (let a = 0; a < selected; a++) {
          let t = rows[a];
          state.sol = String(BigInt(state.sol) - BigInt(t.sol));
          for (let y of t.deltas) {
            let o = (state.tokens[y.mint] ??= { raw: "0", dec: y.dec });
            o.raw = String(BigInt(o.raw) - BigInt(y.delta));
          }
        }
        let t = data[i - 1],
          k = t?.deltas.find(
            (x) => x.mint !== SOL && x.mint !== USD && BigInt(x.delta) < 0n,
          );
        let marker = el("curve").querySelector("line");
        if (marker)
          marker.setAttribute(
            "transform",
            "translate(" + (1000 * i) / (n || 1) + " 0)",
          );
        el("balance").innerHTML = stats([
          ["SOL", (Number(state.sol) / 1e9).toFixed(4)],
          [
            "Token mints",
            Object.values(state.tokens).filter((t) => BigInt(t.raw) > 0n)
              .length,
          ],
          ["Rewound", selected],
          ["Transactions", n],
        ]);
        el("positions").innerHTML =
          "<h3>" +
          (t
            ? "After " + date(t.time)
            : n
              ? "Before " + date(data[0].time)
              : "Current balances") +
          "</h3>" +
          holdings(state, prices);
        el("event").innerHTML = t
          ? '<div class="event">' +
            link(t.sig, "dna") +
            " · " +
            esc(t.labels[0] || "Account update") +
            " · " +
            units(t.sol) +
            " SOL " +
            (k
              ? '<a class="primary" href="#whatif/' +
                t.sig +
                "/" +
                id +
                '">What if I held?</a>'
              : "") +
            "</div>"
          : "";
        el("warn").textContent =
          BigInt(state.sol) < 0n ||
          Object.values(state.tokens).some((t) => BigInt(t.raw) < 0n)
            ? "Incomplete history detected. Negative amounts indicate missing data."
            : "";
      },
      n - before,
    );
    el("jump").onclick = () => {
      let d = Date.parse(el("when").value) / 1000;
      if (!Number.isFinite(d) || !n || d < data[0].time || d > s.time / 1000) {
        el("warn").textContent =
          "Date outside this window. Load older transactions or choose another date.";
        return;
      }
      go(data.filter((x) => x.time <= d).length);
    };
    el("older").onclick = async (e) => {
      clearInterval(labTimer);
      let btn = e.target;
      btn.disabled = true;
      btn.textContent = "Reading…";
      try {
        let next = await api("wallet", id, cursor);
        if (!view.isConnected) return;
        cursor = next.cursor;
        rows.push(...next.rows);
        build(selected);
      } catch {
        btn.disabled = false;
        btn.textContent = "Retry history";
      }
    };
    el("valueAt").onclick = async () => {
      let at = data[n - selected - 1]?.time || data[0]?.time,
        box = document.createElement("div");
      if (!at) {
        el("warn").textContent = "No recorded date.";
        return;
      }
      el("historic").replaceChildren(box);
      box.textContent = "Loading historical closes…";
      let values = [
        ["SOL", SOL, Number(state.sol) / 1e9],
        ...Object.entries(state.tokens)
          .filter(([k, t]) => BigInt(t.raw) > 0n)
          .map(([k, t]) => [tok(k), k, Number(t.raw) / 10 ** t.dec]),
      ];
      let result = await Promise.all(
        values.slice(0, 6).map(async ([name, k, q]) => {
          try {
            let period = k === SOL ? 86400 : 3600,
              prices = await api(
                "chart",
                k,
                "",
                Math.floor(at / period) * period,
              );
            let row = prices.list
              .filter(([ts]) => ts + period <= at && ts + period * 2 >= at)
              .at(-1);
            return [
              name,
              row ? date(row[0]) : "No close",
              money(row?.[1]),
              money(row?.[1] * q),
            ];
          } catch {
            return [name, "Unavailable", "—", "—"];
          }
        }),
      );
      box.innerHTML =
        '<div class="panel"><h3>Historical prices · ' +
        date(at) +
        '</h3><p class="hint">Last completed candle at the selected transaction. Coinbase daily SOL and GeckoTerminal hourly pool closes. Showing ' +
        result.length +
        " of " +
        values.length +
        " assets. Unavailable prices are excluded.</p>" +
        table(["Asset", "Candle start", "Close", "Estimated value"], result) +
        "</div>";
    };
    el("exportState").onclick = () =>
      download("wallet-" + id, {
        state,
        rewound: selected,
        after: data[n - selected - 1]?.sig || null,
        source: "Estimated snapshot from finalized account changes",
        quotes: prices,
      });
    let v = version;
    Promise.all(
      [
        SOL,
        ...new Set([
          ...Object.keys(s.tokens),
          ...rows.flatMap((t) => t.deltas.map((d) => d.mint)),
        ]),
      ]
        .slice(0, 11)
        .map(async (mint) => {
          try {
            prices[mint] = (await api("price", mint)).price;
          } catch {}
        }),
    ).then(() => {
      if (v === version && view.isConnected) {
        el("ledger").innerHTML = tradeBook(data, prices);
        el("positions").querySelector(".scroll").outerHTML = holdings(
          state,
          prices,
        );
      }
    });
  }
  build();
}
async function tokenHistory(id, view) {
  let [meta, early, pair] = await Promise.all([
    api("token", id),
    api("early", id),
    api("price", id).catch(() => null),
  ]);
  if (!view.isConnected) return;
  view.innerHTML =
    stats([
      ["Token", esc(String(meta.symbol || short(id)).slice(0, 14))],
      ["Latest USD", money(pair?.price)],
      ["Pool liquidity", money(pair?.liquidity)],
      ["Venue", esc(pair?.dex || "Unknown")],
    ]) +
    '<div class="bar meta">' +
    esc(meta.name || "Mint") +
    " · " +
    ext(id) +
    '<a href="#whatif/' +
    id +
    '">Simulate a position</a></div><div class="row wrap modes"><button id="first">Earliest mint activity</button><button id="last">Latest mint activity</button>' +
    (pair?.pool
      ? '<button id="migration">Pool opening</button><button id="trades">Recent pool activity</button>'
      : "") +
    '</div><div id="events"></div><h3>Largest token accounts today</h3><p class="hint">Includes pools and vaults. One owner can have several accounts.</p>' +
    table(
      ["Token account", "Units"],
      meta.largest.map((t) => [ext(t.address), units(t.amount, t.decimals)]),
    );
  let rev = 0;
  async function open(key, mode, known) {
    let current = ++rev,
      box = el("events");
    clearInterval(labTimer);
    box.textContent = "Reading activity…";
    try {
      let h = known || (await api(mode, key));
      if (!box.isConnected || current !== rev) return;
      let rows = mode === "early" ? h.rows : h.rows.slice().reverse();
      function display() {
        let curve = rows.filter((t) => t.reserves);
        let migration = rows.find(
          (x) => !x.failed && x.labels.some((l) => /migrat/i.test(l)),
        );
        box.innerHTML =
          '<p class="hint">' +
          (key === id
            ? "Mint references can omit swaps."
            : "Pool " +
              ext(key) +
              " · " +
              (migration
                ? "Migration instruction " + link(migration.sig, "dna")
                : "Migration not verified in this window.")) +
          " " +
          (curve.length
            ? "Raydium LaunchLab · chart shows actual WSOL reserve balances at " +
              curve.length +
              " recorded mint events."
            : "The chart tracks cumulative fee-payer token changes within this window, not supply or full holder history.") +
          '</p><div id="movement"></div><div id="transport"></div><div id="moment"></div><div id="participants"></div><button id="more" ' +
          (h.cursor ? "" : "disabled") +
          ">Load more</button>" +
          timelineRows(rows);
        let amount = (x) => x.deltas.find((d) => d.mint === id)?.delta || "0",
          sum = 0;
        el("movement").innerHTML = plot(
          curve.length
            ? curve.map((t) => Number(t.reserves.lamports))
            : rows.map((x) => (sum += Number(amount(x)))),
        );
        playback(rows.length, (i) => {
          let x = rows[i - 1],
            map = new Map();
          for (let t of rows.slice(0, i))
            map.set(t.owner, (map.get(t.owner) || 0n) + BigInt(amount(t)));
          el("moment").innerHTML = x
            ? '<div class="event">' +
              date(x.time) +
              " · " +
              esc(x.failed ? "Failed" : x.labels.join(" · ") || "Transfer") +
              " · " +
              link(x.sig, "dna") +
              "<h3>" +
              units(amount(x), meta.dec || 0) +
              " units</h3>" +
              (x.reserves
                ? "Curve reserves · " +
                  units(x.reserves.lamports) +
                  " WSOL / " +
                  units(x.reserves.raw, meta.dec || 0) +
                  " tokens"
                : "") +
              "</div>"
            : "Before this window";
          el("participants").innerHTML = table(
            ["Most active fee payers by net change", "Net units"],
            [...map]
              .filter((x) => x[1])
              .sort((a, b) => Math.abs(Number(b[1])) - Math.abs(Number(a[1])))
              .slice(0, 5)
              .map(([k, n]) => [link(k), units(n, meta.dec || 0)]),
          );
        });
        el("more").onclick = async (e) => {
          let btn = e.target;
          btn.disabled = true;
          try {
            let next = await api(mode, key, h.cursor);
            if (!box.isConnected || current !== rev) return;
            clearInterval(labTimer);
            h = next;
            rows =
              mode === "early"
                ? rows.concat(next.rows)
                : next.rows.slice().reverse().concat(rows);
            display();
          } catch {
            btn.disabled = false;
            btn.textContent = "Retry";
          }
        };
      }
      display();
    } catch {
      box.textContent = "Could not load this activity window.";
    }
  }
  el("first").onclick = () => open(id, "early", early);
  el("last").onclick = () => open(id, "recent");
  if (pair?.pool) {
    el("migration").onclick = () => open(pair.pool, "early");
    el("trades").onclick = () => open(pair.pool, "recent");
  }
  open(id, "early", early);
}
async function scenarios(id) {
  headline(
    "HYPOTHETICAL / HISTORICAL PRICES",
    "Butterfly Effect",
    '<a href="#whatif/' +
      sampleTx +
      "/" +
      sampleWallet +
      '">Try a historical sale</a>',
  );
  const lab = el("lab");
  lab.innerHTML =
    '<p class="hint">Compare holding with selling half at 2×, keeping SOL, or splitting an investment across up to five mints. Enter a sale signature to use the recorded token outflow.</p><form id="scenario"><label>Mint list or sale signature<input required id="assets" type="text" value="' +
    (addr.test(id) || signature.test(id) ? id : sampleMint) +
    '"></label><div class="row wrap"><label>USD budget <input type="number" id="capital" min="1" max="1000000000" step="any" value="100"></label><label>Start date <input type="date" id="start"></label><label>Cost per side · % <input type="number" min="0" max="25" step="0.01" id="cost" value="1"></label><button class="primary">Compare</button></div></form><details><summary>Build a basket from another wallet</summary><p class="hint">Use up to five recent incoming mints as an equal-weight watchlist. Includes transfers and airdrops. This does not copy execution prices.</p>' +
    searchForm("") +
    '</details><div id="compare"></div>';
  let out = el("compare");
  el("query").onsubmit = async (e) => {
    e.preventDefault();
    let w = e.target.querySelector("input").value.trim();
    out.textContent = "Reading incoming mints…";
    try {
      let h = await api("wallet", w);
      let mints = [
        ...new Set(
          h.rows.flatMap((x) =>
            x.deltas
              .filter(
                (y) => BigInt(y.delta) > 0n && y.mint !== SOL && y.mint !== USD,
              )
              .map((y) => y.mint),
          ),
        ),
      ].slice(0, 5);
      if (!mints.length) throw Error();
      if (lab.isConnected) el("assets").value = mints.join(", ");
      out.textContent = "Review the mints and select Compare.";
    } catch {
      out.textContent = "No supported incoming mints found.";
    }
  };
  el("scenario").onsubmit = async (e) => {
    e.preventDefault();
    let btn = e.target.querySelector("button"),
      input = el("assets").value.trim(),
      fee = +el("cost").value / 100,
      capital = +el("capital").value,
      start = Date.parse(el("start").value) / 1000 || 0,
      ids = [...new Set(input.split(/[,\s]+/))],
      sale = null;
    out.textContent = "Matching price history…";
    btn.disabled = true;
    try {
      let when = start;
      if (signature.test(input)) {
        let t = await api("tx", input),
          w =
            input === id && addr.test(location.hash.split("/")[2])
              ? location.hash.split("/")[2]
              : t.payer;
        let sells = t.deltas.filter(
          (o) =>
            o.owner === w &&
            o.mint !== USD &&
            o.mint !== SOL &&
            BigInt(o.delta) < 0n,
        );
        if (t.failed || sells.length !== 1)
          throw Error(
            "Choose a successful transaction with one outgoing non-quote mint.",
          );
        let delta = t.balances.find((b) => b.key === w),
          sol =
            Number(BigInt(delta?.after || 0) - BigInt(delta?.before || 0)) /
            1e9;
        for (let o of t.deltas)
          if (o.owner === w && o.mint === SOL) sol += Number(o.delta) / 1e9;
        sale = {
          sig: input,
          owner: w,
          quantity: -Number(sells[0].delta) / 10 ** sells[0].dec,
          sol,
          usdc:
            Number(
              t.deltas.find((o) => o.owner === w && o.mint === USD)?.delta || 0,
            ) / 1e6,
        };
        when = t.time;
        ids = [sells[0].mint];
      }
      if (!ids.length || ids.length > 5 || !ids.every((a) => addr.test(a)))
        throw Error("Use one signature or up to five mint addresses.");
      let sources = await Promise.all(
        [...new Set([...ids, SOL])].map(async (k) => {
          try {
            return await api("chart", k);
          } catch {
            return null;
          }
        }),
      );
      let coins = ids.map((k) => sources.find((x) => x?.id === k)),
        sol = sources.find((x) => x?.id === SOL);
      let missing = ids.filter((_, i) => !coins[i]?.list?.length);
      if (missing.length)
        throw Error(
          "No price history for " +
            missing.map(short).join(", ") +
            ". Remove unavailable mints or retry later.",
        );
      const startTime = when || Math.max(...coins.map((x) => x.list[0][0])),
        result = [],
        traces = [];
      for (let coin of coins) {
        let period = coin.id === SOL ? 86400 : 3600,
          list = coin.list.filter(([s, p]) => s + period > startTime && p > 0);
        if (!list.length || list[0][0] > startTime + period)
          throw Error(
            "Start outside available market history. Earliest candle for " +
              short(coin.id) +
              " is " +
              date(coin.list[0][0]) +
              ".",
          );
        let entry = list[0][1],
          qty = sale
            ? sale.quantity
            : ((capital / coins.length) * (1 - fee)) / entry,
          target = list.find(([, p]) => p >= 2 * entry),
          hold = qty * coin.price * (1 - fee),
          partial = target
            ? hold / 2 + (qty * target[1] * (1 - fee)) / 2
            : hold;
        result.push([
          link(coin.id, "token"),
          date(list[0][0]),
          money(entry),
          money(hold),
          money(partial),
        ]);
        traces.push({
          mint: coin.id,
          qty,
          entry,
          hold,
          partial,
          prices: list,
          quote: coin.price,
          pool: coin.pool,
        });
      }
      let sums = traces.reduce(
          (v, t) => [v[0] + t.hold, v[1] + t.partial],
          [0, 0],
        ),
        solEntry = sol?.list.find(
          ([s]) => s <= startTime && s + 86400 > startTime,
        )?.[1],
        baseline = sale
          ? sale.sol > 0 || sale.usdc > 0
            ? sale.sol * sol?.price + sale.usdc
            : NaN
          : capital;
      let candles = traces[0].prices;
      function near(dt) {
        let v = candles.find(
          ([s]) => s >= startTime + dt && s <= startTime + dt + 3600,
        );
        return money(v?.[1] * traces[0].qty * (1 - fee));
      }
      out.innerHTML =
        stats([
          [sale ? "Net quote today" : "USD budget", money(baseline)],
          ["Hold to now", money(sums[0])],
          ["Sell half at 2×", money(sums[1])],
          [
            "SOL only",
            money(
              sale
                ? sale.sol > 0
                  ? sale.sol * sol?.price
                  : NaN
                : (capital * (1 - fee) ** 2 * sol?.price) / solEntry,
            ),
          ],
        ]) +
        (sale
          ? '<p class="hint">Recorded outflow ' +
            fmt(sale.quantity) +
            " units. Net movement " +
            fmt(sale.sol) +
            " SOL including WSOL, " +
            fmt(sale.usdc) +
            " USDC. Includes fees, rent and unrelated movements. Budget and start date ignored for signatures.</p>"
          : "") +
        table(
          ["Mint", "Entry candle", "Close", "Hold now", "Half at 2×"],
          result,
        ) +
        "<h3>First asset · position value</h3>" +
        plot(candles.map((c) => c[1] * traces[0].qty)) +
        (coins[0].id === SOL
          ? ""
          : table(
              ["After one hour", "After one day", "Latest quote"],
              [[near(3600), near(86400), money(traces[0].hold)]],
            )) +
        '<p class="hint">Approximate USD values using GeckoTerminal hourly closes from the current DexScreener pool and Coinbase daily SOL candles. Date inputs use UTC. The first matching close is the entry. The last candle may still be open. No order-book depth, market impact or guaranteed fills. Assumed cost ' +
        (fee * 100).toFixed(2) +
        '% on each simulated trade. Half-sale proceeds stay in USD. Missing candles are not interpolated.</p><button id="saveSim">Download scenario</button>';
      out.querySelector("#saveSim").onclick = () =>
        download("epoch-scenario", {
          startTime,
          fee,
          capital,
          sale,
          traces,
          solEntry,
          solQuote: sol?.price,
          generated: Date.now(),
        });
    } catch (e) {
      out.textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  };
  if (id) el("scenario").requestSubmit();
}
function capsules(id) {
  headline("WALLET SNAPSHOTS / SOLANA", "Time capsules");
  const lab = el("lab");
  lab.innerHTML =
    '<p class="hint">Keep a wallet snapshot in this browser and download a backup. Pick a future comparison date. This is a reminder date, not an encrypted lock. No assets move.</p>' +
    searchForm(addr.test(id) ? id : "") +
    '<div class="row wrap"><label>Compare in <select id="days">' +
    [7, 30, 100, 365]
      .map((n) => '<option value="' + n + '">' + n + " days</option>")
      .join("") +
    '</select></label><label>Import backup <input type="file" id="import" accept=".json"></label></div><div id="capsStatus" role="status"></div><div id="saved"></div>';
  el("query").querySelector("button").textContent = "Save capsule";
  const saved = el("saved"),
    status = el("capsStatus"),
    current = epoch;
  let entries = JSON.parse(localStorage.epochCapsules || "[]");
  function persist() {
    localStorage.epochCapsules = JSON.stringify(entries);
  }
  async function add(obj) {
    if (!obj.data || (await digest(obj.data)) !== obj.hash)
      throw Error("Digest does not match.");
    let { wallet: s, due } = obj.data;
    if (
      !addr.test(s.address) ||
      !Number.isSafeInteger(due) ||
      !Number.isSafeInteger(s.time) ||
      !/^\d+$/.test(s.sol) ||
      Object.entries(s.tokens).some(
        ([k, v]) =>
          !addr.test(k) ||
          !/^\d+$/.test(v.raw) ||
          !Number.isInteger(v.dec) ||
          v.dec < 0 ||
          v.dec > 255,
      )
    )
      throw Error("Invalid snapshot.");
    if (!entries.some((o) => o.hash === obj.hash))
      entries.unshift({
        data: obj.data,
        hash: obj.hash,
        sig: signature.test(obj.sig) ? obj.sig : null,
      });
    persist();
    display();
    status.textContent = "Saved and verified locally.";
  }
  el("query").onsubmit = async (e) => {
    e.preventDefault();
    let address = e.target.querySelector("input").value.trim(),
      days = +el("days").value;
    status.textContent = "Reading wallet…";
    try {
      let wallet = await api("snapshot", address),
        data = {
          version: 1,
          wallet,
          due: wallet.time + days * 86400000,
          nonce: crypto.randomUUID(),
        };
      if (lab.isConnected) await add({ data, hash: await digest(data) });
    } catch (e) {
      status.textContent = e.message;
    }
  };
  el("import").onchange = async (e) => {
    try {
      let f = e.target.files[0];
      if (f.size > 2000000) throw Error();
      await add(JSON.parse(await f.text()));
    } catch {
      status.textContent = "Invalid file or mismatched digest.";
    }
  };
  function display() {
    saved.innerHTML = entries.length
      ? ""
      : '<p class="hint">No snapshots saved on this device yet.</p>';
    for (let item of entries) {
      let { wallet: s, due } = item.data,
        box = document.createElement("div");
      box.className = "panel";
      box.innerHTML =
        '<div class="bar"><h3>' +
        link(s.address) +
        " · " +
        units(s.sol) +
        ' SOL</h3><span class="mono">' +
        (Date.now() >= due ? "Ready" : "Due") +
        " " +
        date(due / 1000) +
        '</span></div><p class="hint">' +
        date(s.time / 1000) +
        " · " +
        Object.keys(s.tokens).length +
        ' mints. Publishing writes only a salted SHA-256 digest in a public Solana memo. Your signing wallet is public and pays the network fee. Keep your file to verify it later.</p><div class="log">' +
        item.hash +
        '</div><div class="row wrap"><button>Download JSON</button><button>Compare now</button><button class="primary">' +
        (item.sig ? "Verify memo" : "Publish with Phantom") +
        '</button></div><div class="log response"></div><div class="changes"></div>';
      saved.append(box);
      let [dl, cmp, pub] = box.querySelectorAll("button"),
        response = box.querySelector(".response");
      dl.onclick = () => download("epoch-" + item.hash.slice(0, 10), item);
      cmp.onclick = async () => {
        try {
          let next = await api("snapshot", s.address),
            diff = [
              [
                "SOL",
                units(s.sol),
                units(next.sol),
                units(BigInt(next.sol) - BigInt(s.sol)),
              ],
            ];
          for (let k of new Set([
            ...Object.keys(s.tokens),
            ...Object.keys(next.tokens),
          ])) {
            let x = s.tokens[k],
              y = next.tokens[k],
              d = x?.dec ?? y.dec,
              a = x?.raw || "0",
              b = y?.raw || "0";
            diff.push([
              link(k, "token"),
              units(a, d),
              units(b, d),
              units(BigInt(b) - BigInt(a), d),
            ]);
          }
          box.querySelector(".changes").innerHTML = table(
            ["Asset", "Saved", "Now", "Change"],
            diff,
          );
        } catch (e) {
          response.textContent = e.message;
        }
      };
      pub.onclick = async () => {
        try {
          if ((await digest(item.data)) !== item.hash)
            throw Error("Invalid digest");
          if (!item.sig)
            return publishDigest(pub, response, item.hash, current, (sig) => {
              item.sig = sig;
              persist();
              pub.textContent = "Verify memo";
            });
          let tx = await api("tx", item.sig);
          if (
            tx.failed ||
            !tx.steps.some(
              (s) =>
                (s.program === "spl-memo" || s.program.startsWith("MemoSq4")) &&
                s.memo === "Epoch Machine:" + item.hash,
            )
          )
            throw Error("No matching finalized memo.");
          response.innerHTML = "Verified memo · " + ext(item.sig, "tx");
        } catch (e) {
          response.textContent = e.message;
        }
      };
    }
  }
  display();
}
function tradeBook(rows, prices) {
  let books = new Map(),
    trades = [];
  for (let t of rows) {
    let assets = t.deltas.filter((y) => y.mint !== USD && y.mint !== SOL);
    if (t.failed) continue;
    let swap = t.labels.some((s) => /swap|route|buy|sell/i.test(s));
    let usd = t.deltas.find((a) => a.mint === USD),
      ws = t.deltas.find((a) => a.mint === SOL);
    let cash = usd
        ? Number(usd.delta) / 1e6
        : (Number(t.sol) + Number(ws?.delta || 0)) / 1e9,
      quote = usd ? "USDC" : "SOL";
    for (let asset of assets) {
      let id = asset.mint,
        b = books.get(id) || { lots: [], matched: {}, unknown: 0 },
        change = Number(asset.delta) / 10 ** asset.dec;
      books.set(id, b);
      let eligible =
        swap && assets.length === 1 && cash * change < 0 && !(usd && ws);
      if (change > 0)
        b.lots.push({
          q: change,
          price: eligible ? -cash / change : null,
          quote,
        });
      else {
        let left = -change;
        while (left > 1e-12 && b.lots.length) {
          let lot = b.lots[0],
            used = Math.min(lot.q, left);
          if (eligible && lot.price !== null && quote === lot.quote)
            b.matched[quote] =
              (b.matched[quote] || 0) + used * (cash / -change - lot.price);
          else if (eligible) b.unknown += used;
          left -= used;
          lot.q -= used;
          if (lot.q <= 1e-12) b.lots.shift();
        }
        if (eligible) b.unknown += left;
      }
      if (eligible)
        trades.push([
          date(t.time),
          link(id, "token"),
          change > 0 ? "Buy" : "Sell",
          fmt(Math.abs(change)),
          Math.abs(cash).toFixed(6) + " " + quote,
          change < 0
            ? '<a href="#whatif/' +
              t.sig +
              "/" +
              t.owner +
              '">What if I held?</a>'
            : link(t.sig, "dna"),
        ]);
    }
  }
  let report = [];
  for (let [id, b] of books) {
    let realized = Object.entries(b.matched)
      .map(([k, v]) => v.toFixed(6) + " " + k)
      .join(" · ");
    let total = 0,
      qty = 0;
    for (let l of b.lots) {
      let rate = l.quote === "SOL" ? prices[SOL] : 1;
      if (l.price !== null && rate && prices[id]) {
        qty += l.q;
        total += l.q * (prices[id] - l.price * rate);
      }
    }
    if (realized || qty || b.unknown)
      report.push([
        link(id, "token"),
        realized || "—",
        qty ? money(total) : "—",
        b.unknown ? fmt(b.unknown) : "—",
      ]);
  }
  return (
    '<h3>Trade breakdown · loaded window</h3><p class="hint">Estimated FIFO, using only recognized single-asset swaps against SOL or USDC. Earlier inventory and unpriced transfers can change the result. Net SOL includes rent and fees. Open lots compare current token value with holding the quote currency. Unknown basis is excluded.</p>' +
    (report.length
      ? table(
          [
            "Mint",
            "Matched gain / loss",
            "Open lots vs quote",
            "Unmatched sales · units",
          ],
          report,
        )
      : "No matched cost basis in this window.") +
    (trades.length
      ? table(
          ["Time", "Mint", "Side", "Units", "Net quote", "Replay"],
          trades.reverse(),
        )
      : "")
  );
}
