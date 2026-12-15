const $ = (s) => document.querySelector(s),
  paths = {
    play: "M6 4l13 8-13 8z",
    reverse: "M18 4L5 12l13 8z",
    pause: "M8 5v14m8-14v14",
    prev: "M5 5v14m13-14L8 12l10 7z",
    next: "M19 5v14M6 5l10 7-10 7z",
  };
const icon = (k) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="' +
  paths[k] +
  '"/></svg>';
document
  .querySelectorAll("i")
  .forEach((i) => (i.innerHTML = icon(i.dataset.i)));
const bits = (n) => n.toString(2).padStart(16, "0"),
  num = (n) => String(n).padStart(5, "0"),
  app = $("#app"),
  home = $("#home"),
  seek = $("#seek");
let tracks = JSON.parse(
    localStorage.t1tracks ||
      '[{"initial":42333,"seed":42,"fork":0,"parent":0}]',
  ),
  active = 0,
  track = tracks[0],
  pos = 0,
  value = track.initial,
  dir = 0,
  speed = 1,
  page = "",
  demo = false,
  last = 0,
  frac = 0,
  receipt,
  epoch = 0;
function save() {
  localStorage.t1tracks = JSON.stringify(tracks);
}
function button(k, label, fn) {
  let b = document.createElement("button");
  b.title = label;
  b.setAttribute("aria-label", label);
  b.id = k;
  b.innerHTML = "<i>" + icon(k) + "</i>";
  b.onclick = fn;
  $("#keys").append(b);
}
button("prev", "Previous step", () => {
  play(0);
  move(pos - 1);
});
button("reverse", "Run backward", () => play(-1));
button("pause", "Pause", () => play(0));
button("play", "Run forward", () => play(1));
button("next", "Next step", () => {
  play(0);
  move(pos + 1);
});
function play(d, loop = false) {
  demo = loop;
  dir = d;
  if (d === 1 && pos === 10000) move(0);
  if (d === -1 && !pos) move(10000);
  draw();
}
seek.oninput = () => {
  let n = +seek.value;
  play(0);
  move(n);
};
$("#speed").onclick = () => {
  speed = { 1: 2, 2: 4, 4: 0.25, 0.25: 1 }[speed];
  $("#speed").textContent = speed + "×";
};
function move(to) {
  to = Math.max(0, Math.min(10000, to));
  value = run(value, pos, to, track.seed);
  pos = to;
  draw();
}
function draw() {
  waveform();
  if ($("#at")) $("#at").textContent = num(pos);
  if ($("#choose") && !$("#choose").hidden)
    document
      .querySelectorAll("#choose button")
      .forEach((el, i) => (el.textContent = bits(value)[i]));
  if ($("#cursor"))
    $("#cursor").setAttribute(
      "transform",
      "translate(" +
        (24 + (($("#graph").clientWidth - 48) * pos) / 10000) +
        " 0)",
    );
  seek.value = pos;
  seek.style.setProperty("--progress", pos / 100 + "%");
  $("#direction").textContent =
    dir === 1 ? "▶  FORWARD" : dir === -1 ? "◀  REVERSE" : "Ⅱ  PAUSED";
  $("#count").textContent = "STEP " + num(pos) + " / 10000";
  $("#reg strong").textContent = bits(value);
  for (let [i, id] of ["reverse", "pause", "play"].entries())
    $("#" + id).classList.toggle("on", i - 1 === dir);
  if (!page) renderArt(pos);
  if (page === "machine") {
    let { a, b, t, type } = gate(dir < 0 && pos ? pos - 1 : pos, track.seed);
    $("#instruction").textContent =
      pos === 10000 && dir >= 0
        ? "END OF PROGRAM"
        : ["NOT", "CNOT", "TOFFOLI"][type] +
          "  " +
          (type ? "R" + a + "  " : "") +
          (type === 2 ? "R" + b + "  " : "") +
          "· TARGET R" +
          t;
    $("#state").textContent =
      "0x" +
      value.toString(16).toUpperCase().padStart(4, "0") +
      "   /   " +
      value;
    document.querySelectorAll(".tape button").forEach((el, i) => {
      el.textContent = bits(value)[i];
      el.className =
        (+el.textContent ? "bit " : "") + (15 - i === t ? "target" : "");
    });
  }
  if (page === "branches")
    document
      .querySelectorAll(".out")
      .forEach(
        (el, i) =>
          (el.textContent = bits(
            run(tracks[i].initial, 0, pos, tracks[i].seed),
          )),
      );
}
function tick(time) {
  let dt = Math.min(85, time - last);
  last = time;
  if (dir && !document.hidden) {
    frac += dt * speed * (page ? 0.35 : 0.61);
    let n = Math.floor(frac);
    frac -= n;
    if (n) move(pos + n * dir);
    if (pos === 10000 || pos === 0) {
      dir = demo ? -dir : 0;
      draw();
    }
  }
  requestAnimationFrame(tick);
}
$("#open").onclick = () => (location.hash = "runtime");
$("#demo").onclick = () => {
  move(10000);
  play(-1, true);
  $("#deck").scrollIntoView({ behavior: "smooth", block: "nearest" });
};
function fork(bit) {
  let alt = value ^ (1 << bit);
  tracks.push({
    parent: active,
    fork: pos,
    initial: run(alt, pos, 0, track.seed),
    seed: track.seed,
    bit,
  });
  save();
  if (page === "branches") {
    active = tracks.length - 1;
    track = tracks[active];
    value = alt;
    return;
  }
  select(tracks.length - 1);
}
function select(i) {
  active = i;
  track = tracks[i];
  value = run(track.initial, 0, pos, track.seed);
  if (page === "machine") route();
  else location.hash = "machine";
}
function route() {
  clearInterval(labTimer);
  $("#discover").append($("#searchHub"));
  epoch++;
  page = location.hash.slice(1).split("/")[0];
  if (
    ![
      ...Object.keys(consumer),
      "machine",
      "branches",
      "proof",
      "slot",
      "debug",
      "bench",
    ].includes(page)
  )
    page = "";
  app.hidden = !page;
  home.hidden = !!page;
  $("#discover").hidden = !!page;
  $("#decklink").hidden = !!page;
  $("#deck").hidden = [
    ...Object.keys(consumer),
    "proof",
    "slot",
    "debug",
    "bench",
  ].includes(page);
  document
    .querySelectorAll("nav a")
    .forEach((a) =>
      a.classList.toggle("active", a.hash === "#" + page || (!page && !a.hash)),
    );
  app.innerHTML = "";
  window.scrollTo(0, 0);
  if (!page) {
    play(matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1, true);
    return;
  }
  dir = 0;
  demo = false;
  if (Object.hasOwn(consumer, page))
    return consumer[page](location.hash.split("/")[1] || "");
  if (page === "slot") return slotLab(epoch);
  if (page === "debug") return debugLab();
  if (page === "bench") return benchmark(epoch);
  app.innerHTML =
    "<small><b></b> EPOCH MACHINE &nbsp; / &nbsp; " +
    (active ? "BRANCH " + active : "ORIGIN") +
    "</small>";
  if (page === "machine") {
    app.innerHTML +=
      '<div class="bar"><h2>Time Machine</h2><a class="primary" href="#proof">Create receipt</a></div><div class="panel"><div class="bar mono"><span id="instruction"></span><span id="state"></span></div><div class="tape"></div><p>Select a bit to fork this state. The highlighted register is the gate target. Use the controls below to step through the circuit or run it backward.</p><div class="bar"><div class="row wrap"><button id="back">Rewind to start</button><button id="end">Run to end</button></div><a href="#branches">Compare timelines (' +
      tracks.length +
      ')</a></div></div><div class="panel"><h3>Program settings</h3><div class="row wrap"><label>Input <input id="input" type="text" size="16" maxlength="16" value="' +
      bits(track.initial) +
      '"></label><label>Gate seed <input type="text" id="seed" size="5" value="' +
      track.seed +
      '"></label><button id="new">New run</button></div><div id="notice"></div><span class="mono">16 BITS &nbsp; / &nbsp; 10,000 GATES &nbsp; / &nbsp; NOT · CNOT · TOFFOLI</span></div>';
    for (let i = 15; i >= 0; i--) {
      let el = document.createElement("button");
      el.title = "Fork at R" + i;
      el.onclick = () => fork(i);
      $(".tape").append(el);
    }
    $("#back").onclick = () => {
      if (pos) play(-1);
    };
    $("#end").onclick = () => {
      play(0);
      move(10000);
    };
    $("#new").onclick = () => {
      let seed = +$("#seed").value;
      if (
        !/^[01]{16}$/.test($("#input").value) ||
        !Number.isInteger(seed) ||
        seed < 0 ||
        seed > 65535
      )
        return ($("#notice").textContent =
          "Use 16 binary digits and a seed from 0 to 65535.");
      tracks.push({
        initial: parseInt($("#input").value, 2),
        seed,
        parent: null,
        fork: 0,
      });
      save();
      pos = 0;
      select(tracks.length - 1);
    };
  }
  if (page === "branches") {
    app.innerHTML +=
      '<div class="bar"><h2>Timelines</h2><button id="fork" class="primary">Fork register</button></div><div class="bar"><span id="tip">Select a line to follow its register, or drag the playhead below.</span><span class="mono">STEP <span id="at"></span></span></div><div id="choose" hidden></div><div id="graph"></div>';
    tracks.forEach((t, i) => {
      let card = document.createElement("div");
      card.className = "branch" + (i === active ? " active" : "");
      card.innerHTML =
        "<span>" +
        (i ? "Timeline " + i : "Origin") +
        '</span><span class="mono">' +
        (t.bit != null
          ? "T" + t.parent + " / flipped R" + t.bit + " at " + num(t.fork)
          : "Seed " + t.seed + " / " + bits(t.initial)) +
        '</span><strong class="out"></strong><button>Inspect</button>';
      card.querySelector("button").onclick = () => select(i);
      app.append(card);
    });
    timeline();
    if (tracks.length === 1) {
      let ex = document.createElement("button");
      ex.textContent = "Try a two-fork example";
      ex.onclick = () => {
        play(0);
        move(2350);
        fork(5);
        active = 0;
        track = tracks[0];
        value = run(track.initial, 0, pos, track.seed);
        move(5640);
        fork(11);
        move(7040);
        route();
      };
      $("#tip").replaceWith(ex);
    }
    $("#fork").onclick = () => {
      play(0);
      let box = $("#choose");
      box.hidden = !box.hidden;
      box.innerHTML =
        '<p>Choose a bit to flip at this step. Your original timeline stays intact.</p><div class="tape"></div>';
      for (let i = 15; i >= 0; i--) {
        let el = document.createElement("button");
        el.textContent = (value >> i) & 1;
        el.title = "R" + i;
        el.onclick = () => {
          fork(i);
          route();
        };
        box.querySelector(".tape").append(el);
      }
    };
    app.insertAdjacentHTML(
      "beforeend",
      '<p style="max-width:none;font-size:13px;margin-top:16px">Dashed lines show the reconstructed input history before each fork. Timelines are saved in this browser.</p>',
    );
  }
  if (page === "proof") proof();
  draw();
}
window.onhashchange = route;
move(3100);
route();
requestAnimationFrame(tick);
function compute(data) {
  return new Promise((resolve, reject) => {
    let w = new Worker("worker.js");
    w.onmessage = (e) => {
      w.terminate();
      resolve(e.data);
    };
    w.onerror = () => {
      w.terminate();
      reject(Error("Execution worker unavailable"));
    };
    w.postMessage(data);
  });
}
async function proof() {
  let current = epoch;
  app.innerHTML +=
    '<h2>Execution receipt</h2><div class="panel" id="receipt">Replaying operations…</div><div class="panel"><h3>Verify a receipt</h3><p>Import a JSON file to independently recompute the forward trace, its hash and the recovered state on this device.</p><input type="file" accept=".json" id="file"><div class="log" id="result"></div></div>';
  $("#file").onchange = async (e) => {
    let result = $("#result");
    try {
      let file = e.target.files[0];
      if (!file || file.size > 5000) throw Error();
      let d = JSON.parse(await file.text());
      if (
        ![d.initial, d.steps, d.seed].every(
          (n) => Number.isInteger(n) && n >= 0 && n <= 65535,
        ) ||
        d.steps > 10000
      )
        throw Error();
      let r = await compute(d);
      if (
        !Object.keys(r).every((k) => r[k] === d[k]) ||
        r.recovered !== r.initial
      )
        throw Error();
      result.textContent = "Verified locally · " + r.digest;
    } catch {
      result.textContent =
        "Verification failed · invalid receipt or mismatched trace.";
    }
  };
  let r = await compute({
    initial: track.initial,
    seed: track.seed,
    steps: pos,
  });
  if (epoch !== current) return;
  $("#receipt").innerHTML =
    "<small>ROUND TRIP " +
    (r.initial === r.recovered ? "VERIFIED" : "FAILED") +
    '</small><div class="log">Steps       ' +
    pos +
    "\nInput       " +
    bits(r.initial) +
    "\nOutput      " +
    bits(r.final) +
    "\nRecovered   " +
    bits(r.recovered) +
    "\nSHA-256     " +
    r.digest +
    '</div><p>Save the receipt to reproduce this run. Publishing adds only the receipt digest to a public Solana mainnet memo. Phantom will show the SOL network fee before you sign.</p><div class="row wrap"><button id="download">Download JSON</button><button id="publish">Publish with Phantom</button></div><div id="notice"></div>';
  $("#download").onclick = () => {
    let a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(r, null, 2)], { type: "application/json" }),
    );
    a.download = "epoch-machine-" + r.digest.slice(0, 10) + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  $("#publish").onclick = (e) =>
    publishDigest(e.currentTarget, $("#notice"), r.digest, current);
}
async function publishDigest(btn, out, hash, current, done) {
  btn.disabled = true;
  try {
    const wallet = window.phantom?.solana;
    if (!wallet?.isPhantom)
      throw Error("Open this page in a browser with Phantom installed.");
    if (!window.solanaWeb3)
      await new Promise((ok, no) => {
        let s = document.createElement("script");
        s.src = "sol.js";
        s.onload = ok;
        s.onerror = no;
        document.head.append(s);
      });
    const { PublicKey, Transaction, TransactionInstruction, Connection } =
        window.solanaWeb3,
      c = new Connection(location.origin + "/rpc", "confirmed");
    const { publicKey } = await wallet.connect();
    if (
      (await c.getGenesisHash()) !==
      "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d"
    )
      throw Error("Mainnet unavailable");
    let life = await c.getLatestBlockhash(),
      tx = new Transaction({ feePayer: publicKey, ...life }).add(
        new TransactionInstruction({
          programId: new PublicKey(
            "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
          ),
          keys: [],
          data: new TextEncoder().encode("Epoch Machine:" + hash),
        }),
      );
    if (epoch !== current) return;
    let { signature } = await wallet.signAndSendTransaction(tx);
    done?.(signature);
    let link = document.createElement("a");
    link.href =
      "https://explorer.solana.com/tx/" + encodeURIComponent(signature);
    link.textContent = "View on Solana Explorer";
    out.replaceChildren("Submitted · ", link);
    for (let i = 0; i < 24; i++) {
      await new Promise((ok) => setTimeout(ok, 1800));
      let s = (await c.getSignatureStatuses([signature])).value[0];
      if (s?.err) {
        out.replaceChildren("Failed · ", link);
        break;
      }
      if (["confirmed", "finalized"].includes(s?.confirmationStatus)) {
        out.replaceChildren("Confirmed · ", link);
        return;
      }
    }
  } catch (err) {
    out.append(" " + (err.message || "Unable to publish."));
  } finally {
    btn.disabled = false;
  }
}

;(() => {
  const button = document.getElementById("copyMint");
  const mint = document.getElementById("epochMint");
  if (!button || !mint) return;
  let timer;
  button.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(mint.textContent.trim());
      button.textContent = "Copied";
    } catch {
      const range = document.createRange();
      range.selectNodeContents(mint);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = "Select";
    }
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = "Copy"; }, 1800);
  });
})();
