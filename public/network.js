consumer.network = () => {
  headline(
    "COMPUTE LABS / WEBASSEMBLY",
    "Worker network",
    '<a href="#market">Marketplace</a><a href="#runtime">Native SVM replay</a>',
  );
  const root = el("lab");
  root.innerHTML = `<p class="hint">Explore alternate starting states for your Time Machine circuit. Browsers run 10,000 gates per input. The coordinator reverses every output independently before accepting it.</p>
<div id="netStats"></div>
<section class="panel"><div class="bar wrap"><h3>Browser sessions</h3><div class="row wrap"><a class="primary" href="/join" target="_blank" rel="noopener">Open local worker</a><button id="shareNet">Invite a worker</button></div></div>
<p class="hint" id="peers"></p>
<div id="inviteBox" hidden><p>Share this private HTTPS link with trusted workers. Anyone with the link can contribute until you close access or one hour passes.</p><div class="row wrap"><input readonly aria-label="Join URL" id="inviteUrl"><button id="copyNet">Copy link</button><button id="closeNet">Close access</button></div></div>
</section>
<section class="panel"><div class="bar wrap"><h3>Parallel state sweep</h3><span class="mono">16 BIT / 256 INPUTS PER TASK</span></div>
<div class="row wrap"><label>Seed <input type="number" min="0" max="65535" id="netSeed" value="${track.seed}"></label><label>First input <input type="number" min="0" max="65535" id="netStart" value="${track.initial}"></label><label>Inputs <select id="netCount"><option value="4096">4,096</option><option value="16384">16,384</option><option value="65536">65,536 · full range</option></select></label><button class="primary" id="startNet">Run sweep</button><button id="exportNet" hidden>Save receipt</button></div>
<p id="netError" role="alert"></p><div id="netReport"></div></section>
<section class="panel"><h3>Verify a saved sweep</h3><p class="hint">Recompute the digest and reverse every output here in your browser. Files stay on this device.</p><input type="file" id="checkNet" aria-label="Sweep receipt" accept=".json"><p role="status" id="checkMsg"></p></section>`;
  let busy = false,
    running = false;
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
    if (!r.ok) throw Error(x.error || "Check input values");
    return x;
  };
  async function update(action = "status", args) {
    if (busy && action === "status") return;
    const serial = ++update.seq;
    busy = true;
    try {
      const { invite, workers, job: j } = await api(action, args);
      if (!root.isConnected || serial !== update.seq) return;
      running = !!j && !j.finished;
      const n = j?.parts.filter((s) => s.done).length || 0;
      el("netStats").innerHTML = stats([
        ["Sessions", workers.length],
        ["Invited sessions", workers.filter((w) => w.remote).length],
        ["Verified inputs", fmt(n * 256)],
        ["Rejected tasks", j?.rejected || 0],
      ]);
      el("peers").textContent =
        workers
          .map((w) => w.name + (w.offer ? " (paid)" : ""))
          .join("   /   ") ||
        "Open a worker and press Start worker in volunteer mode. Return here to run a sweep.";
      el("shareNet").hidden = !!invite;
      el("inviteBox").hidden = !invite;
      if (invite) el("inviteUrl").value = invite;
      el("startNet").textContent = running ? "Cancel sweep" : "Run sweep";
      for (let k of ["netSeed", "netStart", "netCount"])
        el(k).disabled = running;
      el("exportNet").hidden = !j?.finished;
      const totals = {};
      for (const s of j?.parts || [])
        if (s.done) totals[s.name] = (totals[s.name] || 0) + s.len;
      el("netReport").innerHTML = j
        ? `<div class="bar wrap"><strong>${j.finished ? "Verified" : workers.length ? "Computing" : "Waiting for workers"} · ${n} / ${j.parts.length} tasks</strong><span class="mono">${fmt(n * 256 * j.steps)} FORWARD GATES · ${((j.finished || Date.now()) - j.started) / 1000} s</span></div><div class="netGrid">${j.parts.map((s) => '<i title="Input ' + s.start + '" class="' + (s.done ? (s.name.startsWith("Invited") ? "lanDone" : "ok") : s.checking ? "checking" : "") + '"></i>').join("")}</div>${Object.entries(
            totals,
          )
            .map(
              ([k, v]) =>
                '<p class="mono"><span class="netDot ' +
                (k.startsWith("Invited") ? "lanDone" : "ok") +
                '"></span>' +
                k +
                " · " +
                fmt(v) +
                " inputs verified</p>",
            )
            .join(
              "",
            )}<p class="hint">Seed ${j.seed} · First input ${j.start} · Ranges wrap at 65,536. Timing includes dispatch and inverse checks.</p>${j.digest ? '<p class="mono netHash">SHA-256 / ' + j.digest + "</p>" : ""}`
        : '<p class="hint">Choose inputs to test, or run the entire 16-bit state space. No wallet required.</p>';
      if (action !== "status") el("netError").textContent = "";
    } catch (e) {
      if (root.isConnected) el("netError").textContent = e.message;
    } finally {
      if (serial === update.seq) busy = false;
    }
  }
  update.seq = 0;
  el("checkNet").onchange = async (e) => {
    const f = e.target.files[0],
      msg = el("checkMsg");
    if (!f) return;
    e.target.disabled = true;
    msg.textContent = "Reversing saved outputs…";
    const w = new Worker("/check-receipt.js");
    const finish = (text) => {
      msg.textContent = text;
      w.terminate();
      e.target.disabled = false;
      e.target.value = "";
    };
    w.onmessage = (event) => finish(event.data);
    w.onerror = () => finish("Could not start receipt verification.");
    try {
      if (f.size > 2000000) throw Error();
      w.postMessage(JSON.parse(await f.text()));
    } catch {
      finish("Select a JSON sweep receipt under 2 MB.");
    }
  };
  el("shareNet").onclick = () => update("share");
  el("closeNet").onclick = () => update("close");
  el("copyNet").onclick = async () => {
    try {
      await navigator.clipboard.writeText(el("inviteUrl").value);
      el("copyNet").textContent = "Copied";
    } catch {
      el("inviteUrl").select();
    }
  };
  el("startNet").onclick = () =>
    update(running ? "cancel" : "start", {
      seed: el("netSeed").valueAsNumber,
      start: el("netStart").valueAsNumber,
      count: +el("netCount").value,
    });
  el("exportNet").onclick = async () =>
    download("epoch-sweep", await api("export"));
  update();
  labTimer = setInterval(() => update(), 2000);
};
