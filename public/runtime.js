consumer.runtime = () => {
  headline(
    "PARALLEL EXECUTION / LITESVM",
    "SVM Runtime",
    '<a href="#network">Worker network</a><a href="#slot">Full block balances</a>',
  );
  el("lab").innerHTML =
    '<p class="hint">Run signed System Program transfers in isolated Rust workers. Each worker checks the signature, executes the transaction, restores its VM checkpoint and executes it again.</p><div id="batch"></div>';
  mountBatch(el("batch"), "latest");
};
function mountBatch(box, source) {
  box.className = "panel";
  box.innerHTML =
    '<div class="bar"><h3>Parallel execution</h3><span class="mono">SOLANA / HISTORICAL REPLAY</span></div><p class="hint">Up to 64 eligible transactions per slot. Writable accounts use recorded lamports and assumed empty system data. Historical blockhash expiry is disabled. Nothing is broadcast.</p><div class="row wrap"><select aria-label="Input block"><option value="latest">Latest finalized slot</option><option value="recorded">Slot 481840064 · 8 transfers</option>' +
    (Number(source)
      ? '<option value="' + source + '">Slot ' + source + "</option>"
      : "") +
    '</select><select aria-label="Workers">' +
    [1, 2, 4, 8]
      .map(
        (n) =>
          '<option value="' +
          n +
          '" ' +
          (n === 4 ? "selected" : "") +
          ">" +
          n +
          " worker" +
          (n === 1 ? "" : "s") +
          "</option>",
      )
      .join("") +
    '</select><button class="primary" id="runVM">Execute batch</button></div><div class="vmReport" aria-live="polite"></div>';
  let [src, num] = box.querySelectorAll("select"),
    btn = box.querySelector("button"),
    out = box.querySelector(".vmReport");
  src.value = source;
  btn.onclick = async () => {
    btn.disabled = src.disabled = num.disabled = true;
    out.textContent = "Loading signatures and executing…";
    try {
      let result = await fetch(
          "/execute?source=" + src.value + "&workers=" + num.value,
          { method: "POST" },
        ),
        b = await result.json();
      if (!result.ok) throw Error(b.error);
      if (!out.isConnected) return;
      let passed = b.results.filter((r) => r.ok);
      out.innerHTML =
        stats([
          ["Matched", passed.length + " / " + b.results.length],
          ["Rounds", b.rounds],
          ["Batch · ms", b.elapsed.toFixed(1)],
          ["VM units", fmt(passed.reduce((a, r) => a + r.cu, 0))],
        ]) +
        '<div class="bar"><span class="mono">SLOT ' +
        b.slot +
        " · " +
        (b.results.some((r) => r.host.startsWith("SSH"))
          ? "SSH WORKERS ENABLED"
          : "VERCEL WORKERS") +
        '</span><button>Export run</button></div><div class="timelineVM">' +
        Array.from(
          { length: b.count },
          (_, i) =>
            "<div><span>Worker " +
            (i + 1) +
            "</span><div>" +
            b.results
              .filter((r) => r.lane === i + 1)
              .map(
                (r) =>
                  '<i title="Transaction ' +
                  r.index +
                  '" style="left:' +
                  (r.start / b.elapsed) * 100 +
                  "%;width:" +
                  (r.elapsed / b.elapsed) * 100 +
                  "%;background:" +
                  (r.ok ? "#ef5615" : "#83827c") +
                  '"></i>',
              )
              .join("") +
            "</div></div>",
        ).join("") +
        "</div>" +
        table(
          [
            "Transaction",
            "Worker",
            "Round",
            "First pass · μs",
            "Fees · lamports",
            "Rollback & rerun",
          ],
          b.results.map((r) => [
            ext(r.signature, "tx"),
            r.host + " / " + r.lane,
            r.round,
            r.ok ? fmt(r.us) : "—",
            r.ok ? fmt(r.fee) : "—",
            r.ok ? "Matched" : "Failed verification",
          ]),
        ) +
        '<p class="hint">Bars show dispatch through completion, including IPC. Checks cover reported fees, writable lamport balances, restored local account contents and signature history. This does not reverse a finalized slot or reproduce every account on a validator.</p>';
      out.querySelector("button").onclick = () =>
        download("epoch-runtime-" + b.slot, b);
    } catch (e) {
      out.textContent = e.message;
    } finally {
      btn.disabled = src.disabled = num.disabled = false;
    }
  };
}
let provingLib;
async function library() {
  if (!provingLib)
    provingLib = new Promise((resolve, reject) => {
      let s = document.createElement("script");
      s.src = "/prover.js";
      s.onload = () => resolve(window.snarkjs);
      s.onerror = () => reject(Error("Prover unavailable"));
      document.head.append(s);
    });
  return provingLib;
}
function programCodes(gates) {
  return Array.from({ length: 28 }, (_, i) => {
    if (!gates[i]) return 0;
    let [kind, a, b, t] = gates[i];
    return (
      (1 << t) | ((kind ? 1 << a : 0) << 8) | ((kind === 2 ? 1 << b : 0) << 8)
    );
  });
}
function mountProof(area, get) {
  area.insertAdjacentHTML(
    "beforeend",
    '<div class="panel" id="zk"><small><b></b> GROTH16 / BN254</small><h3>Prove circuit execution</h3><p class="hint">Prove a transition between two salted commitments using the current eight-bit program. The gates and final R0 bit are public. Input, remaining output bits and salt stay in this browser. The regular circuit export reveals the input. Share only the proof file for privacy.</p><div class="row wrap"><button id="prove" class="primary">Generate proof</button><label>Verify proof file <input id="zkFile" type="file" accept=".json"></label></div><div id="zkResult" class="log" role="status"></div><p class="hint">Local development setup with a single operator. Verification runs in the browser against the bundled key. This proof covers the circuit, not Solana transactions. <a href="/circuit.circom">Circuit source</a> · <a href="/vk.json">Verification key</a></p></div>',
  );
  const out = el("zkResult"),
    input = el("zkFile"),
    btn = el("prove");
  async function handle(file) {
    let { gates, initial, revision } = get(),
      code = programCodes(gates);
    out.textContent = file
      ? "Checking proof…"
      : "Generating private witness and proof…";
    btn.disabled = input.disabled = true;
    try {
      let lib = await library(),
        vk = await (await fetch("/vk.json")).json(),
        obj;
      if (file) {
        if (file.size > 32000) throw Error();
        obj = JSON.parse(await file.text());
      } else {
        let nonce = BigInt(
          "0x" +
            Array.from(crypto.getRandomValues(new Uint8Array(30)), (n) =>
              n.toString(16).padStart(2, "0"),
            ).join(""),
        ).toString();
        obj = await lib.groth16.fullProve(
          { start: initial, code, nonce },
          "/circuit.wasm",
          "/epoch.zkey",
          undefined,
          undefined,
          { singleThread: true },
        );
      }
      let { proof, publicSignals: s } = obj;
      if (
        !Array.isArray(s) ||
        s.length !== 31 ||
        !s.every(
          (x) => typeof x === "string" && /^(0|[1-9][0-9]{0,76})$/.test(x),
        ) ||
        !(await lib.groth16.verify(vk, s, proof))
      )
        throw Error();
      let matches = code.every((x, i) => String(x) === s[i + 3]);
      if (!file && !matches) throw Error();
      out.textContent =
        "Proof verified · Public R0 = " +
        s[2] +
        " · " +
        (matches && get().revision === revision
          ? "Program matches editor"
          : "Different program or editor changed") +
        "\nInput commitment   " +
        s[0] +
        "\nOutput commitment  " +
        s[1];
      if (!file) {
        let save = document.createElement("button");
        save.textContent = "Download proof";
        save.onclick = () =>
          download("epoch-groth16", { proof, publicSignals: s });
        out.append(save);
      }
    } catch (e) {
      out.textContent = file
        ? "Verification failed. Check the proof and public signals."
        : "Proof generation or self-check failed. " + e.message;
    } finally {
      btn.disabled = input.disabled = false;
      input.value = "";
    }
  }
  btn.onclick = () => handle();
  input.onchange = () => {
    if (input.files[0]) handle(input.files[0]);
  };
}
