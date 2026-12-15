let labTimer, block;
const el = (id) => document.getElementById(id),
  short = (s) => s.slice(0, 6) + "…" + s.slice(-5),
  fmt = (x) => x.toLocaleString("en-US");
function headline(tag, title, actions = "") {
  app.innerHTML =
    "<small><b></b>" +
    tag +
    '</small><div class="bar"><h2>' +
    title +
    '</h2><div class="row wrap">' +
    actions +
    '</div></div><div id="lab"></div>';
}
function stats(items) {
  return (
    '<div class="stats">' +
    items
      .map(([a, b]) => "<div><span>" + a + "</span><h3>" + b + "</h3></div>")
      .join("") +
    "</div>"
  );
}
function download(name, obj) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }),
  );
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
async function digest(a) {
  return Array.from(
    new Uint8Array(
      await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(a)),
      ),
    ),
    (x) => x.toString(16).padStart(2, "0"),
  ).join("");
}
function replay(b) {
  let start = Array(b.keys.length);
  for (let t of b.tx) for (let [k, w, a] of t[3]) start[k] ??= BigInt(a);
  let state = start.slice(),
    step = 0;
  function seekTo(n) {
    while (step !== n) {
      let fw = n > step,
        t = b.tx[fw ? step : step - 1];
      for (let [k, w, a, z] of t[3]) {
        if (state[k] !== BigInt(fw ? a : z))
          throw Error(
            "Recorded balances are discontinuous at transaction " + step,
          );
        state[k] += (BigInt(z) - BigInt(a)) * (fw ? 1n : -1n);
      }
      step += fw ? 1 : -1;
    }
  }
  function snapshot() {
    return b.keys.map((k, i) => [k, String(state[i])]);
  }
  seekTo(b.tx.length);
  let final = snapshot();
  seekTo(0);
  if (state.some((x, i) => x !== start[i])) throw Error("Round trip failed");
  return { seekTo, snapshot, final, state };
}
async function slotLab(id) {
  headline(
    "SOLANA / ACCOUNT ANALYSIS",
    "Slot Lab",
    '<button id="sample">Recorded block</button><button class="primary" id="latest">Load latest finalized</button>',
  );
  const lab = el("lab");
  lab.insertAdjacentHTML(
    "beforebegin",
    '<form class="search" id="specific"><input required type="number" placeholder="Enter a finalized slot" min="1" max="9999999999"><button>Replay slot</button></form>',
  );
  el("specific").onsubmit = (e) => {
    e.preventDefault();
    let s = el("specific").querySelector("input").value;
    location.hash = "slot/" + s;
  };
  async function load(source) {
    clearInterval(labTimer);
    el("latest").disabled = el("sample").disabled = true;
    lab.innerHTML = "<p>Reading finalized block…</p>";
    try {
      let data = source ? await (await fetch(source)).json() : block;
      if (epoch !== id) return;
      clearInterval(labTimer);
      let r = replay(data),
        first = await digest(r.snapshot()),
        lastHash = await digest(r.final);
      if (epoch !== id) return;
      block = data;
      let { tx, keys, slot } = data,
        n = tx.length,
        index = 0;
      lab.innerHTML =
        '<div class="bar meta"><a target="_blank" rel="noopener" href="https://explorer.solana.com/block/' +
        slot +
        '">Slot ' +
        fmt(slot) +
        "</a><span>" +
        new Date(data.time * 1000).toUTCString() +
        " · " +
        (slot === 481840064 ? "Recorded sample" : "Finalized RPC snapshot") +
        '</span></div><div id="metrics"></div><div id="batch"></div><div class="bar"><h3>Balance replay</h3><div class="row wrap"><button id="rew">Rewind</button><button id="advance">Play</button><button id="stop">Pause</button><button id="finish">End</button></div></div><input id="slider" aria-label="Transactions applied" type="range" min="0" max="' +
        n +
        '"><div id="detail"></div><div class="panel"><h3>Most written accounts</h3><div id="hot"></div></div><div class="panel"><div class="bar"><h3>Round trip verified</h3><button id="save">Export evidence</button></div><p>Reversed all recorded lamport deltas across ' +
        fmt(keys.length) +
        ' accounts. This checks balance reconstruction only. Program data, token units and validator state are outside this check.</p><div class="log">Initial and recovered SHA-256<br>' +
        first +
        "<br>Final SHA-256<br>" +
        lastHash +
        "</div></div>";
      let slider = el("slider");
      function show(i) {
        index = Math.min(n, Math.max(0, i));
        r.seekTo(index);
        slider.value = index;
        let j = Math.max(0, index - 1),
          t = tx[j];
        let rows = t[3].filter((x) => x[2] !== x[3]);
        el("detail").innerHTML =
          '<div class="bar meta"><span>' +
          index +
          " / " +
          n +
          " applied · " +
          (index
            ? (t[2] ? "Failed" : "Succeeded") +
              " · Fee " +
              fmt(t[1]) +
              " lamports"
            : "Before transaction 1") +
          '</span><a target="_blank" rel="noopener" href="https://explorer.solana.com/tx/' +
          t[0] +
          '">' +
          short(t[0]) +
          "</a></div>" +
          '<div class="scroll"><table><thead><tr><th>Account</th><th>Before</th><th>Change</th><th>Current lamports</th></tr></thead><tbody>' +
          rows
            .map(
              ([k, w, a, z]) =>
                '<tr><td><a target="_blank" rel="noopener" href="https://explorer.solana.com/address/' +
                keys[k] +
                '">' +
                short(keys[k]) +
                "</a></td><td>" +
                fmt(BigInt(a)) +
                "</td><td>" +
                fmt(r.state[k] - BigInt(a)) +
                "</td><td>" +
                fmt(r.state[k]) +
                "</td></tr>",
            )
            .join("") +
          "</tbody></table></div>";
      }
      const counts = keys.map((k, i) => [i, 0]);
      for (let t of tx) for (let [k, w] of t[3]) counts[k][1] += w;
      let hot = counts.sort((a, b) => b[1] - a[1]).slice(0, 4);
      el("metrics").innerHTML = stats([
        ["Block transactions", fmt(n)],
        ["Accounts", fmt(keys.length)],
        ["Failed", tx.filter((t) => t[2]).length],
        ["Most writes", hot[0][1]],
      ]);
      mountBatch(el("batch"), slot === 481840064 ? "recorded" : slot);
      el("hot").innerHTML = hot
        .map(
          ([k, w]) =>
            '<div class="heat"><a target="_blank" rel="noopener" href="https://explorer.solana.com/address/' +
            keys[k] +
            '">' +
            short(keys[k]) +
            '</a><div style="width:' +
            (100 * w) / hot[0][1] +
            '%"></div><span>' +
            w +
            " writes</span></div>",
        )
        .join("");
      show(
        tx.findIndex((t) => t[3].filter((x) => x[2] !== x[3]).length > 3) + 1 ||
          1,
      );
      function playSlot(d) {
        clearInterval(labTimer);
        if (index === 0 && d < 0) show(n);
        if (index === n && d > 0) show(0);
        labTimer = setInterval(() => {
          show(index + d);
          if (!index || index === n) clearInterval(labTimer);
        }, 90);
      }
      slider.oninput = () => {
        clearInterval(labTimer);
        show(+slider.value);
      };
      el("rew").onclick = () => playSlot(-1);
      el("advance").onclick = () => playSlot(1);
      el("stop").onclick = () => clearInterval(labTimer);
      el("finish").onclick = () => {
        clearInterval(labTimer);
        show(n);
      };
      el("save").onclick = () =>
        download("slot-" + slot, {
          ...data,
          first,
          lastHash,
          format:
            "tx = [signature,fee,failed,accounts]. account = [key index,writable,before,after]. Hash JSON array of [key,lamports string] in keys order using SHA-256.",
        });
    } catch (e) {
      lab.textContent = e.message.startsWith("Recorded")
        ? e.message
        : "Could not read this block. Try the recorded block or reload the latest finalized slot.";
    } finally {
      if (epoch === id) el("latest").disabled = el("sample").disabled = false;
    }
  }
  el("latest").onclick = () => load("/slot");
  el("sample").onclick = () => load("/sample");
  let target = location.hash.split("/")[1];
  await load(
    /^\d{1,10}$/.test(target) && target !== "481840064"
      ? "/slot/" + target
      : target
        ? "/sample"
        : block
          ? null
          : "/sample",
  );
}
function debugLab() {
  headline(
    "TRACE ANALYSIS / 16 BIT",
    "Fault debugger",
    '<button id="randomize">Random fault</button>',
  );
  let lab = el("lab");
  lab.innerHTML =
    '<p class="hint">Inject one bit flip after a gate. Both runs then use identical reversible gates, so two different states cannot merge. That lets us binary-search for the first mismatch.</p><div class="row wrap"><label>After gate <input id="fault" type="number" min="1" max="10000" value="7319"></label><label>Register <select id="bit">' +
    Array.from(
      { length: 16 },
      (_, i) => '<option value="' + i + '">R' + i + "</option>",
    ).join("") +
    '</select></label><button class="primary" id="find">Locate fault</button></div><div id="report"></div>';
  function locate() {
    let f = +el("fault").value,
      k = +el("bit").value,
      out = el("report");
    if (!Number.isInteger(f) || f < 1 || f > 10000) {
      out.textContent = "Enter a gate from 1 to 10,000.";
      return;
    }
    let a = new Uint16Array(10001),
      b = new Uint16Array(10001);
    a[0] = b[0] = track.initial;
    for (let j = 1; j <= 10000; j++) {
      a[j] = applyGate(a[j - 1], j - 1, track.seed);
      b[j] = applyGate(b[j - 1], j - 1, track.seed) ^ (j === f ? 1 << k : 0);
    }
    let lo = 0,
      hi = 10000,
      probes = [];
    while (hi - lo > 1) {
      let mid = (hi + lo) >> 1;
      probes.push({ lo, hi, mid, ok: a[mid] === b[mid] });
      if (a[mid] === b[mid]) lo = mid;
      else hi = mid;
    }
    let diff = a[hi] ^ b[hi],
      reverse = run(b[10000], 10000, hi, track.seed),
      fixed = run(reverse ^ diff, hi, 0, track.seed);
    out.innerHTML =
      stats([
        ["First mismatch", fmt(hi)],
        ["Comparisons", probes.length],
        ["Flipped bit", "R" + Math.log2(diff)],
        ["Repaired input", fixed === track.initial ? "Match" : "Failed"],
      ]) +
      "<h3>State at gate " +
      hi +
      "</h3>" +
      [a[hi], b[hi]]
        .map(
          (v, j) =>
            '<div class="comparison"><span>' +
            (j ? "Faulted" : "Original") +
            "</span>" +
            bits(v)
              .split("")
              .map(
                (bit, i) =>
                  '<strong class="' +
                  ((diff >> (15 - i)) & 1 ? "marked" : "") +
                  '">' +
                  bit +
                  "</strong>",
              )
              .join("") +
            "</div>",
        )
        .join("") +
      '<p class="hint">Both full traces were generated locally. The comparison count covers the search only. Reversing to the mismatch, correcting the bit and rewinding recovered ' +
      bits(fixed) +
      '.</p><div class="bar"><h3>Search history</h3><button id="inspectFault">Fork at mismatch</button></div><div class="probes">' +
      probes
        .map(
          (p) =>
            "<div><span>" +
            num(p.mid) +
            '</span><div><i style="left:' +
            p.lo / 100 +
            "%;width:" +
            (p.hi - p.lo) / 100 +
            '%"></i><b style="left:' +
            p.mid / 100 +
            '%"></b></div><span>' +
            (p.ok ? "Match" : "Mismatch") +
            "</span></div>",
        )
        .join("") +
      "</div>";
    el("inspectFault").onclick = () => {
      move(hi);
      fork(Math.log2(diff));
    };
  }
  el("randomize").onclick = () => {
    el("fault").value = 1 + Math.floor(Math.random() * 10000);
    el("bit").value = Math.floor(Math.random() * 16);
    locate();
  };
  el("find").onclick = locate;
  locate();
}
function benchmark(id) {
  headline("LOCAL WORKER / PERFORMANCE", "Memory benchmark");
  el("lab").innerHTML =
    '<p class="hint">Compare two ways to recover a 16-bit input. Store a snapshot after each gate or keep the final register and execute every gate in reverse.</p><div class="row wrap"><select id="size" aria-label="Gate count"><option value="100000">100,000 gates</option><option value="1000000" selected>1 million gates</option><option value="5000000">5 million gates</option></select><button id="measure" class="primary">Run benchmark</button></div><div id="results"></div>';
  el("measure").onclick = () => {
    let w = new Worker("bench.js"),
      n = +el("size").value;
    el("results").textContent = "Running five trials…";
    el("measure").disabled = el("size").disabled = true;
    w.onerror = () => {
      w.terminate();
      if (id === epoch) {
        el("results").textContent = "Benchmark failed";
        el("measure").disabled = el("size").disabled = false;
      }
    };
    w.onmessage = ({ data: d }) => {
      w.terminate();
      if (id !== epoch) return;
      el("measure").disabled = el("size").disabled = false;
      const t = (v) => (v < 0.01 ? "&lt;0.01" : v.toFixed(2));
      el("results").innerHTML =
        stats([
          ["Gates", fmt(n)],
          ["Snapshot bytes", fmt(d.bytes)],
          ["Inverse state bytes", "2"],
          ["Recovery", d.ok ? "Match" : "Failed"],
        ]) +
        '<h3>Median execution time · 5 trials</h3><div class="scroll"><table><tr><th>Method</th><th>Forward (ms)</th><th>Recover (ms)</th><th>Retained state</th></tr><tr><td>Stored history</td><td>' +
        t(d.times[0]) +
        "</td><td>" +
        t(d.times[1]) +
        "</td><td>" +
        fmt(d.bytes) +
        " B</td></tr><tr><td>Inverse gates</td><td>" +
        t(d.times[2]) +
        "</td><td>" +
        t(d.times[3]) +
        '</td><td>2 B</td></tr></table></div><p class="hint">State bytes count only register payloads. Both methods also need the program seed and step count. Snapshot recovery reads index zero directly. Inverse recovery trades that fast lookup for a full reverse pass. Timings vary by device and browser.</p><button id="export">Export raw trials</button>';
      el("export").onclick = () => download("benchmark-" + n, d);
    };
    w.postMessage({ n, seed: track.seed, initial: track.initial });
  };
}
