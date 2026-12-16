(function () {
  const execute = typeof module === "object" ? require("./engine.js").run : run;
  const bits = (x) => x.toString(2).padStart(16, "0");
  function distance(x) {
    let n = 0;
    while (x) {
      n++;
      x &= x - 1;
    }
    return n;
  }
  function entropy(ones) {
    const p = ones / 17;
    return ones === 0 || ones === 17
      ? 0
      : -p * Math.log2(p) - (1 - p) * Math.log2(1 - p);
  }
  function experiment(initial, seed, steps) {
    if (
      ![initial, seed, steps].every(Number.isInteger) ||
      initial < 0 ||
      initial > 65535 ||
      seed < 0 ||
      seed > 65535 ||
      steps < 1 ||
      steps > 10000
    )
      throw Error("Invalid input");
    const rows = Array.from({ length: 17 }, (_, i) => {
      const input = i ? initial ^ (1 << (i - 1)) : initial;
      const states = new Uint16Array(steps + 1);
      states[0] = input;
      for (let j = 0; j < steps; j++)
        states[j + 1] = execute(states[j], j, j + 1, seed);
      return {
        input,
        states,
        recovered: execute(states[steps], steps, 0, seed),
      };
    });
    const samples = Array.from({ length: Math.min(64, steps) + 1 }, (_, i) => {
      const at = Math.round((i * steps) / Math.min(64, steps));
      const h = Array.from({ length: 16 }, (_, k) =>
        entropy(rows.reduce((n, r) => n + ((r.states[at] >> k) & 1), 0)),
      );
      return { at, h };
    });
    const mean = Array.from(
      rows[0].states,
      (a, i) =>
        rows.slice(1).reduce((s, r) => s + distance(r.states[i] ^ a), 0) / 16,
    );
    return { initial, seed, steps, rows, samples, mean };
  }
  if (typeof module === "object") {
    module.exports = { experiment, entropy, distance };
    return;
  }
  consumer.entropy = () => {
    headline(
      "REVERSIBLE COMPUTE / LOCAL",
      "Compute Entropy Lab",
      '<a href="#universes">Parallel Universe Lab</a>',
    );
    const root = el("lab");
    root.innerHTML = `<div id="entropyLab">
 <p>Change one bit. Follow the ripple through a 16-bit circuit, then reverse every gate.</p>
 <form id="enForm" class="enControls"><label>Input state<input required type="number" min="0" max="65535" id="enInput"></label><label>Seed<input required type="number" min="0" max="65535" id="enSeed"></label>
 <label>Gates<select id="enGates"><option>64</option><option selected>512</option><option>2048</option><option>10000</option></select></label><button class="primary">Run experiment</button><button type="button" id="enExport">Export JSON</button></form>
 <div id="enStats"></div>
 <div class="enGrid"><section>
 <div class="enLine"><h3>Avalanche effect</h3><span class="mono" id="enGate"></span></div>
 <div class="enLegend"><span>Selected flip</span><span>Mean of 16 flips</span></div>
 <canvas id="enChart" aria-label="Hamming distance by gate. Use the gate slider for exact values."></canvas>
 <input type="range" id="enSeek" aria-label="Gate position" min="0">
 <div class="enLine"><div class="row wrap"><button id="enPrev">−1</button><button id="enPlay">Replay</button><button id="enNext">+1</button></div><button id="enPeak">Find peak</button></div>
 </section><section><h3>Single-bit probe</h3><p class="hint">Choose an input register. R0 is the rightmost bit.</p>
 <div id="enFlips"></div><div id="enValues"></div><div id="enRecovery" class="mono"></div></section></div>
 <div class="enLine"><h3>State heatmap</h3><select aria-label="Heatmap measure" id="enMode"><option value="entropy">Bit entropy</option><option value="flip">Changed bits</option></select></div>
 <p id="enExplain" class="hint"></p><canvas id="enMap" aria-label="Register heatmap. Select a column to inspect a checkpoint."></canvas>
 <div class="enLine"><span id="enRead" class="mono" role="status"></span><span id="enScale"></span></div>
 <p class="hint">Hamming distance counts differing bits. Entropy measures the balance of zeros and ones in each register across the baseline and all 16 single-bit variants. It ranges from 0 to 1 bit. Reversible gates preserve the information in the full state even as individual registers change.</p>
 </div>`;
    const get = (k) => root.querySelector("#en" + k);
    get("Input").value = track.initial;
    get("Seed").value = track.seed;
    let result,
      flip = 0,
      at,
      delta,
      peak,
      timer;
    const colors = [
      "#efeee7",
      "#fbd9bb",
      "#f9b687",
      "#f89359",
      "#f46c2e",
      "#e74b0a",
      "#ae3506",
    ];
    function canvas(key, height) {
      const node = get(key),
        w = node.clientWidth,
        ctx = node.getContext("2d"),
        s = Math.min(devicePixelRatio, 2);
      node.width = Math.round(w * s);
      node.height = Math.round(height * s);
      ctx.scale(s, s);
      ctx.font = "11px monospace";
      return { ctx, w };
    }
    function graph() {
      const { ctx, w } = canvas("Chart", 190),
        x = (i) => 28 + (i * (w - 36)) / result.steps,
        y = (v) => 12 + (16 - v) * 10;
      ctx.fillStyle = "#66665e";
      ctx.lineWidth = 1;
      for (let n = 0; n <= 16; n += 4) {
        ctx.fillText(n, 2, y(n) + 4);
        ctx.strokeStyle = "#dcdcd4";
        ctx.beginPath();
        ctx.moveTo(28, y(n));
        ctx.lineTo(w - 8, y(n));
        ctx.stroke();
      }
      for (const [values, color] of [
        [result.mean, "#292923"],
        [delta, "#ef5314"],
      ]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        values.forEach((v, i) => ctx.lineTo(x(i), y(v)));
        ctx.stroke();
      }
    }
    function map() {
      const { ctx, w } = canvas("Map", 275),
        bw = (w - 40) / result.samples.length,
        isH = get("Mode").value === "entropy";
      ctx.fillStyle = "#62625b";
      for (let k = 0; k < 16; k++) ctx.fillText("R" + k, 0, 12 + (15 - k) * 16);
      result.samples.forEach(({ at: i, h }, j) => {
        const xor = result.rows[0].states[i] ^ result.rows[flip + 1].states[i];
        h.forEach((v, k) => {
          ctx.fillStyle =
            colors[isH ? Math.round(v * 6) : ((xor >> k) & 1) * 6];
          ctx.fillRect(35 + j * bw, 16 * (15 - k), Math.max(1, bw - 1), 14);
        });
      });
      ctx.fillStyle = "#62625b";
      ctx.fillText("0", 35, 271);
      ctx.textAlign = "right";
      ctx.fillText(result.steps + " gates", w - 5, 271);
      get("Explain").textContent = isH
        ? "Each column samples a checkpoint. Darker cells indicate a more even split between 0 and 1."
        : "Orange marks registers where the selected run differs from the baseline at each checkpoint.";
      get("Scale").textContent = isH ? "0 to 1 bit" : "Same / changed";
    }
    function inspect() {
      const a = result.rows[0].states[at],
        b = result.rows[flip + 1].states[at];
      get("Gate").textContent = "Gate " + fmt(at) + " / " + fmt(result.steps);
      get("Seek").value = at;
      get("Prev").disabled = at === 0;
      get("Next").disabled = at === result.steps;
      get("Chart").style.setProperty("--at", at / result.steps);
      get("Values").innerHTML =
        "<small>Baseline</small><code>" +
        bits(a) +
        "</code><small>R" +
        flip +
        " flipped</small><code>" +
        [...bits(b)]
          .map((x, i) => (x === bits(a)[i] ? x : "<em>" + x + "</em>"))
          .join("") +
        "</code><p>" +
        delta[at] +
        " / 16 bits differ · Mean " +
        result.mean[at].toFixed(2) +
        "</p>";
    }
    function select() {
      const row = result.rows[flip + 1];
      delta = Array.from(row.states, (x, i) =>
        distance(x ^ result.rows[0].states[i]),
      );
      peak = delta.indexOf(Math.max(...delta));
      get("Stats").innerHTML = stats([
        ["Final distance", delta.at(-1) + " / 16"],
        ["Peak distance", delta[peak] + " / 16"],
        [
          "Inputs recovered",
          result.rows.filter((r) => r.input === r.recovered).length + " / 17",
        ],
      ]);
      get("Recovery").textContent =
        "Reverse check · " +
        row.input +
        " → " +
        row.states.at(-1) +
        " → " +
        row.recovered;
      for (const btn of get("Flips").children)
        btn.setAttribute("aria-pressed", Number(btn.value) === flip);
      graph();
      map();
      inspect();
      read(result.samples.length - 1, flip);
    }
    function read(j, k) {
      const { at: i, h } = result.samples[j];
      const a = (result.rows[0].states[i] >> k) & 1,
        b = (result.rows[flip + 1].states[i] >> k) & 1;
      get("Read").textContent =
        "Gate " +
        i +
        " · R" +
        k +
        " · " +
        (get("Mode").value === "entropy"
          ? h[k].toFixed(4) + " bits"
          : "Baseline " + a + " / probe " + b);
    }
    function stop() {
      clearInterval(timer);
      get("Play").textContent = "Replay";
      timer = null;
    }
    function seek(i) {
      stop();
      at = Math.min(result.steps, Math.max(0, i));
      inspect();
    }
    for (let k = 15; k >= 0; k--) {
      const btn = document.createElement("button");
      btn.value = k;
      btn.textContent = "R" + k;
      btn.onclick = () => {
        stop();
        flip = k;
        select();
      };
      get("Flips").append(btn);
    }
    get("Map").onpointermove = get("Map").onclick = (e) => {
      const j = Math.max(
          0,
          Math.min(
            result.samples.length - 1,
            Math.floor(
              ((e.offsetX - 35) / (e.target.clientWidth - 40)) *
                result.samples.length,
            ),
          ),
        ),
        k = Math.max(0, 15 - Math.floor(e.offsetY / 16));
      if (e.type === "click") seek(result.samples[j].at);
      read(j, k);
    };
    get("Mode").onchange = () => {
      map();
      read(result.samples.length - 1, flip);
    };
    get("Seek").oninput = (e) => seek(+e.target.value);
    get("Chart").onclick = (e) =>
      seek(
        Math.round(
          ((e.offsetX - 28) * result.steps) / (e.target.clientWidth - 36),
        ),
      );
    get("Prev").onclick = () => seek(at - 1);
    get("Next").onclick = () => seek(at + 1);
    get("Peak").onclick = () => seek(peak);
    get("Play").onclick = () => {
      if (timer) return stop();
      if (at === result.steps) at = 0;
      get("Play").textContent = "Pause";
      timer = setInterval(() => {
        at = Math.min(result.steps, at + Math.ceil(result.steps / 120));
        inspect();
        if (at === result.steps) stop();
      }, 55);
    };
    get("Form").onsubmit = (e) => {
      e.preventDefault();
      stop();
      result = experiment(
        +get("Input").value,
        +get("Seed").value,
        +get("Gates").value,
      );
      get("Seek").max = at = result.steps;
      select();
    };
    get("Export").onclick = () =>
      download("epoch-entropy-" + result.seed, {
        version: 1,
        ...result,
        flip,
        gate: at,
        delta,
        rows: result.rows.map((r) => ({ ...r, states: Array.from(r.states) })),
      });
    get("Form").requestSubmit();
    const resize = new ResizeObserver(() => {
      graph();
      map();
    });
    resize.observe(get("Chart"));
    window.addEventListener(
      "hashchange",
      () => {
        clearInterval(timer);
        resize.disconnect();
      },
      { once: true },
    );
  };
})();
