consumer.universes = () => {
  headline(
    "REVERSIBLE COMPUTE / LOCAL",
    "Parallel Universe Lab",
    '<a href="#machine">Time Machine</a>',
  );
  const root = el("lab");
  root.innerHTML = `<div id="universes"><p>At each checkpoint, keep the state or flip one bit. Compare the outcomes, then undo every gate and flip.</p>
<form class="uform" id="uform"><label>Initial state<input id="uinput" required type="number" min="0" max="65535"></label>
<label>First seed<input id="useed" type="number" min="0" max="65535" required></label>
<label>Gates per path<select id="ugates"><option>1000</option><option selected>10000</option></select></label>
<label>Paths<select id="udepth"><option value="4">16</option><option value="6" selected>64</option><option value="8">256</option></select></label>
<label>Sweeps<input type="number" id="uruns" value="1" min="1" max="1" required></label>
<button class="primary" id="ugo">Run universes</button></form>
<div class="row wrap"><button id="utier">Check $EPOCH stake</button><span id="uaccess" class="hint">Observer · 1 sweep. Each extra sweep advances the seed by one.</span></div>
<p role="status" id="ustatus" class="umeta"></p>
<div id="uout" hidden><div class="row wrap"><label>Inspect sweep<select id="uchoice"></select></label><button id="ufar">Most different</button><button id="usave">Export receipt</button></div>
<div id="ustats"></div><div class="umap"><div><div class="ulabel"><span>INPUT</span><span>FORKS</span><span>OUTPUT</span></div><canvas id="utree" aria-label="Execution paths. Use the path slider to inspect each outcome."></canvas></div>
<div class="udetail"><h3 id="uname"></h3><label>Path<input id="upath" type="range" min="0"></label><p id="udecisions" class="umeta"></p>
<label>Checkpoint<input type="range" min="0" id="ustep"></label><div id="ubits"></div><div class="row wrap"><button id="uback">Rewind</button><button id="unext">Forward</button></div></div></div>
<div class="umeta" id="uhash"></div></div>
<p class="hint">Each sweep uses the 16-bit Time Machine engine in local workers. Checkpoints are evenly spaced. Decision 1 flips R0 at the first fork, R1 at the second, and so on. Orange marks differences from path 0. No on-chain state changes.</p>
<label>Recompute a saved sweep<input type="file" accept=".json" id="ucheck"></label><p id="uverified" role="status"></p></div>`;
  const u = (k) => root.querySelector("#u" + k),
    num = (k) => Number(u(k).value),
    bin = (x, n = 16) => x.toString(2).padStart(n, "0"),
    distance = (a, b) => bin(a ^ b).split("1").length - 1;
  u("input").value = track.initial;
  u("seed").value = track.seed;
  let reports = [],
    item,
    limit = 1,
    lanes = 1,
    busy = false;
  u("tier").onclick = async () => {
    const btn = u("tier");
    btn.disabled = true;
    try {
      const wallet = window.phantom?.solana;
      if (!wallet) throw Error("Open this page with Phantom to check stake.");
      const { publicKey } = await wallet.connect();
      const res = await fetch("/api/epoch?wallet=" + publicKey.toString(), {
        cache: "no-store",
      });
      if (!res.ok) throw Error("Stake lookup unavailable");
      const { position } = await res.json();
      if (!wallet.publicKey?.equals(publicKey)) throw Error("Wallet changed");
      const tier = [1e11, 5e11, 1e12].filter(
        (n) => !position.unlock && position.amount >= n,
      ).length;
      limit = [1, 4, 12, 24][tier];
      lanes = [1, 1, 4, 8][tier];
      u("runs").max = limit;
      u("runs").value = limit;
      u("access").textContent =
        ["Observer", "Operator", "Architect", "Validator"][tier] +
        " · " +
        limit +
        " sweeps · " +
        lanes +
        " concurrent sweep lane(s)";
      wallet.once?.("disconnect", reset);
      wallet.on?.("accountChanged", reset);
    } catch (e) {
      u("access").textContent = e.message;
    } finally {
      btn.disabled = false;
    }
  };
  function reset() {
    limit = lanes = 1;
    u("runs").max = u("runs").value = 1;
    u("access").textContent = "Observer · 1 sweep";
  }
  async function compute(config, width) {
    const count = 2 ** config.depth;
    const rows = (
      await Promise.all(
        Array.from(
          { length: width },
          (_, i) =>
            new Promise((resolve, reject) => {
              const w = new Worker("/universe-worker.js");
              const finish = (fn, v) => {
                clearTimeout(timeout);
                w.terminate();
                fn(v);
              };
              const timeout = setTimeout(
                () => finish(reject, Error("Worker timed out")),
                30000,
              );
              w.onerror = () =>
                finish(reject, Error("Worker failed. Reload and retry."));
              w.onmessage = (e) => finish(resolve, e.data);
              w.postMessage({
                config,
                start: Math.floor((count * i) / width),
                end: Math.floor((count * (i + 1)) / width),
              });
            }),
        ),
      )
    ).flat();
    if (
      rows.length !== count ||
      rows.some((r, i) => r.recovered !== config.initial || r.id !== i)
    )
      throw Error("State recovery failed");
    const report = { version: "epoch-universe-1", config, rows };
    return { ...report, sha256: await digest(report) };
  }
  function draw() {
    if (!item || !root.isConnected) return;
    const c = u("tree"),
      w = c.clientWidth,
      h = c.clientHeight,
      ctx = c.getContext("2d"),
      d = item.config.depth,
      id = num("path"),
      step = num("step");
    c.width = w * 2;
    c.height = h * 2;
    ctx.scale(2, 2);
    const X = (i) => 13 + (i * (w - 26)) / (d + 1),
      Y = (i, j) => 10 + ((h - 20) * (j + 0.5)) / 2 ** Math.min(i, d);
    function edge(i, j, hot) {
      const a = X(i - 1),
        b = X(i),
        y = Y(i, j),
        z = Y(i - 1, i > d ? j : j >> 1);
      ctx.beginPath();
      ctx.moveTo(a, z);
      ctx.bezierCurveTo((a + b) / 2, z, (a + b) / 2, y, b, y);
      ctx.strokeStyle = hot ? "#f45516" : "#26282055";
      ctx.lineWidth = hot ? 2.6 : Math.min(1, h / (2 ** Math.min(i, d) * 3));
      ctx.stroke();
    }
    for (let i = 1; i <= d + 1; i++)
      for (let j = 0; j < 2 ** Math.min(i, d); j++) edge(i, j, false);
    for (let i = 0; i <= d + 1; i++) {
      const j = id >> Math.max(0, d - i);
      if (i) edge(i, j, true);
      ctx.beginPath();
      ctx.arc(X(i), Y(i, j), i === step ? 6 : 3, 0, 7);
      ctx.fillStyle = i === step ? "#191b16" : "#f45516";
      ctx.fill();
    }
    const a = item.rows[0].states[step],
      b = item.rows[id].states[step];
    u("name").textContent = "Path " + id + " / " + (2 ** d - 1);
    u("decisions").textContent =
      "Decisions  " +
      bin(id, d) +
      " · Gate " +
      Math.floor((item.config.steps * step) / (d + 1));
    u("bits").innerHTML =
      '<small>Baseline</small><div class="ubits">' +
      bin(a) +
      '</div><small>Selected</small><div class="ubits">' +
      [...bin(b)]
        .map((x, i) => (x === bin(a)[i] ? x : "<b>" + x + "</b>"))
        .join("") +
      "</div><p>" +
      distance(a, b) +
      " of 16 bits differ</p>";
    u("back").disabled = !step;
    u("next").disabled = step === d + 1;
  }
  function show() {
    item = reports[num("choice")];
    const { rows, config, sha256 } = item;
    const end = rows.map((r) => r.states.at(-1)),
      diff = end.map((v) => distance(v, end[0]));
    u("stats").innerHTML = stats([
      ["Paths", rows.length],
      ["Distinct outputs", new Set(end).size],
      ["Max bit changes", Math.max(...diff)],
      ["Recovered", rows.length + " / " + rows.length],
    ]);
    u("hash").textContent = "Sweep SHA-256 · " + sha256;
    u("path").max = rows.length - 1;
    u("step").max = u("step").value = config.depth + 1;
    u("far").onclick = () => {
      u("path").value = diff.indexOf(Math.max(...diff));
      u("step").value = config.depth + 1;
      draw();
    };
    u("far").onclick();
  }
  u("tree").onclick = (e) => {
    u("path").value = Math.floor(
      ((e.offsetY - 10) / (e.target.clientHeight - 20)) * item.rows.length,
    );
    draw();
  };
  u("path").oninput = u("step").oninput = draw;
  u("back").onclick = () => {
    u("step").stepDown();
    draw();
  };
  u("next").onclick = () => {
    u("step").stepUp();
    draw();
  };
  u("choice").onchange = show;
  u("save").onclick = () =>
    download("epoch-universe-" + item.config.seed, item);
  const observer = new ResizeObserver(draw);
  observer.observe(u("tree"));
  window.addEventListener("hashchange", () => observer.disconnect(), {
    once: true,
  });
  u("form").onsubmit = async (e) => {
    e.preventDefault();
    if (busy || !u("form").reportValidity()) return;
    const n = num("runs"),
      seed = num("seed"),
      initial = num("input"),
      depth = num("depth"),
      steps = num("gates");
    if (n > limit) return;
    busy = true;
    u("go").disabled = true;
    u("out").hidden = true;
    item = null;
    const start = performance.now(),
      count = Math.min(n, lanes),
      width = n === 1 ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
    let next = 0,
      done = 0;
    reports = [];
    try {
      u("status").textContent = "Running forward and reverse passes…";
      await Promise.all(
        Array.from({ length: count }, async () => {
          while (next < n && root.isConnected) {
            const i = next++;
            reports[i] = await compute(
              { initial, seed: (seed + i) % 65536, depth, steps },
              width,
            );
            u("status").textContent =
              "Recovered " + ++done + " / " + n + " sweeps";
          }
        }),
      );
      if (!root.isConnected) return;
      u("status").textContent =
        fmt(n * 2 ** depth) +
        " paths recovered · " +
        width * count +
        " local worker(s) · " +
        Math.round(performance.now() - start) +
        " ms";
      u("choice").innerHTML = reports
        .map(
          ({ config }, i) =>
            '<option value="' + i + '">Seed ' + config.seed + "</option>",
        )
        .join("");
      u("out").hidden = false;
      show();
    } catch (err) {
      u("status").textContent = err.message;
    } finally {
      busy = false;
      u("go").disabled = false;
    }
  };
  u("check").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    u("verified").textContent = "Recomputing…";
    try {
      if (f.size > 100000) throw Error();
      const x = JSON.parse(await f.text()),
        { initial, seed, depth, steps } = x.config;
      if (
        ![initial, seed, depth, steps].every(Number.isInteger) ||
        ![4, 6, 8].includes(depth) ||
        ![1000, 10000].includes(steps) ||
        Math.min(initial, seed) < 0 ||
        Math.max(initial, seed) > 65535
      )
        throw Error();
      const result = await compute({ initial, seed, depth, steps }, 2);
      if (JSON.stringify(result) !== JSON.stringify(x)) throw Error();
      u("verified").textContent =
        "Verified locally · " +
        result.rows.length +
        " paths · " +
        result.sha256;
    } catch {
      u("verified").textContent =
        "Verification failed. Check the receipt and retry.";
    }
  };
  u("form").requestSubmit();
};
