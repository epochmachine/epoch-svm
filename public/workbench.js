consumer.explore = () => {
  headline("SOLANA MAINNET", "Travel back through Solana");
  el("lab").append(el("searchHub"));
};
consumer.circuit = () => {
  headline(
    "COMPUTE / REVERSIBLE LOGIC",
    "Circuit Lab",
    '<button id="preset">Load example</button><button id="saveCircuit" class="primary">Export circuit</button>',
  );
  const example = () => [
    [2, 0, 1, 4],
    [1, 4, 0, 6],
    [0, 0, 0, 2],
    [2, 6, 2, 7],
    [1, 7, 0, 3],
    [1, 0, 0, 5],
    [2, 3, 5, 4],
    [0, 0, 0, 1],
  ];
  let gates = example(),
    initial = 11,
    step = 0;
  const name = ["NOT", "CNOT", "Toffoli"],
    reg = (label, id, n) =>
      "<label>" +
      label +
      ' <select id="' +
      id +
      '">' +
      Array.from(
        { length: 8 },
        (_, i) =>
          "<option " +
          (n === i ? "selected" : "") +
          ' value="' +
          i +
          '">R' +
          i +
          "</option>",
      ).join("") +
      "</select></label>";
  el("lab").innerHTML =
    '<p class="hint">Build a program on eight wires. Click an input bit to flip it, then step through the gates. Each gate is its own inverse.</p><div class="row wrap" id="composer"><select aria-label="Gate type" id="kind"><option>NOT</option><option>CNOT</option><option selected>Toffoli</option></select>' +
    reg("Control", "aWire", 0) +
    reg("Second", "bWire", 1) +
    reg("Target", "targetWire", 7) +
    '<button class="primary" id="appendGate">Add gate</button><button id="removeGate">Undo</button><button id="emptyCircuit">Clear</button></div><div id="invalid" role="status"></div><div id="logic"></div><div class="bar"><div class="row wrap"><button id="inverse">Step back</button><button id="advanceGate">Step forward</button><button id="execute" class="primary">Run circuit</button><button id="restore">Reverse all</button></div><span id="position" class="mono"></span></div><div id="logicStats"></div><div class="bar"><h3>Exhaustive verification</h3><button id="verifyAll">Check 256 inputs</button></div><div id="verdict" class="log" aria-live="polite"></div>';
  const apply = (v, [k, a, b, t]) =>
    k === 0 || ((v >> a) & 1 && (k === 1 || (v >> b) & 1)) ? v ^ (1 << t) : v;
  const bin = (v) => v.toString(2).padStart(8, "0");
  let value = initial,
    revision = 0;
  function seek(n) {
    while (step < n) value = apply(value, gates[step++]);
    while (step > n) value = apply(value, gates[--step]);
    paint();
  }
  function reset() {
    revision++;
    if (el("zkResult")) el("zkResult").textContent = "";
    step = 0;
    value = initial;
    el("verdict").textContent =
      "Run the forward and inverse programs for every possible byte.";
    el("invalid").textContent = "";
    paint();
  }
  function paint() {
    let w = Math.max(620, 180 + gates.length * 83),
      y = (i) => 65 + i * 35,
      x = (i) => 110 + ((w - 210) * (i + 0.5)) / Math.max(gates.length, 1),
      svg =
        '<svg viewBox="0 0 ' +
        w +
        ' 355" style="min-width:' +
        Math.min(2500, w) +
        'px" role="group" aria-label="Reversible logic circuit"><text x="17" y="22">INPUT</text><text x="' +
        (w - 80) +
        '" y="22">STATE</text>';
    for (let i = 0; i < 8; i++) {
      let yy = y(i);
      svg +=
        '<path d="M85 ' +
        yy +
        "H" +
        (w - 65) +
        '" stroke="#c3c5ba"/><g tabindex="0" role="button" aria-label="Flip R' +
        i +
        '" data-bit="' +
        i +
        '"><text x="16" y="' +
        (yy + 4) +
        '">R' +
        i +
        '</text><rect x="50" y="' +
        (yy - 13) +
        '" width="29" height="26" rx="4" fill="#20221c"/><text x="61" y="' +
        (yy + 4) +
        '" fill="white">' +
        ((initial >> i) & 1) +
        '</text></g><text x="' +
        (w - 45) +
        '" y="' +
        (yy + 4) +
        '">' +
        ((value >> i) & 1) +
        "</text>";
    }
    gates.forEach(([k, a, b, t], i) => {
      let xx = x(i),
        c = i < step ? "#ec5215" : "#292b26",
        controls = [a, b].slice(0, k),
        ys = [...controls, t].map(y);
      svg +=
        '<g data-gate="' +
        i +
        '"><rect x="' +
        (xx - 33) +
        '" width="66" height="350" fill="' +
        (i === step ? "#ed570e10" : "transparent") +
        '"/><text text-anchor="middle" x="' +
        xx +
        '" y="22">' +
        name[k] +
        '</text><path stroke="' +
        c +
        '" stroke-width="2" d="M' +
        xx +
        " " +
        Math.min(...ys) +
        "V" +
        Math.max(...ys) +
        '"/>' +
        controls
          .map(
            (v) =>
              '<circle cx="' +
              xx +
              '" cy="' +
              y(v) +
              '" r="5" fill="' +
              c +
              '"/>',
          )
          .join("") +
        '<circle cx="' +
        xx +
        '" cy="' +
        y(t) +
        '" r="11" fill="#fff" stroke="' +
        c +
        '" stroke-width="2"/><path stroke="' +
        c +
        '" stroke-width="2" d="M' +
        (xx - 7) +
        " " +
        y(t) +
        'h14m-7 -7v14"/></g>';
    });
    el("logic").innerHTML = svg + "</svg>";
    el("position").textContent = "GATE " + step + " / " + gates.length;
    el("logicStats").innerHTML = stats([
      ["Input", bin(initial)],
      ["Current", bin(value)],
      ["Bits changed", (value ^ initial).toString(2).split("1").length - 1],
      ["Gates", gates.length],
    ]);
    el("inverse").disabled = el("restore").disabled = !step;
    el("advanceGate").disabled = step === gates.length;
  }
  el("logic").onclick = (e) => {
    let g = e.target.closest("g");
    if (!g) return;
    if (g.dataset.bit != null) {
      initial ^= 1 << Number(g.dataset.bit);
      reset();
    } else seek(+g.dataset.gate + 1);
  };
  el("logic").onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      el("logic").onclick(e);
    }
  };
  el("kind").onchange = () => {
    el("aWire").disabled = el("kind").selectedIndex === 0;
    el("bWire").disabled = el("kind").selectedIndex < 2;
  };
  el("appendGate").onclick = () => {
    let k = el("kind").selectedIndex,
      a = +el("aWire").value,
      b = +el("bWire").value,
      t = +el("targetWire").value;
    if (new Set([t, a, b].slice(0, k + 1)).size !== k + 1)
      return (el("invalid").textContent =
        "Use different registers for controls and target.");
    if (gates.length >= 28)
      return (el("invalid").textContent =
        "This editor supports 28 gates per circuit.");
    gates.push([k, a, b, t]);
    reset();
    el("logic").scrollLeft = el("logic").scrollWidth;
  };
  el("preset").onclick = () => {
    gates = example();
    initial = 11;
    reset();
  };
  el("removeGate").onclick = () => {
    gates.pop();
    reset();
  };
  el("emptyCircuit").onclick = () => {
    gates = [];
    reset();
  };
  el("advanceGate").onclick = () => seek(Math.min(gates.length, step + 1));
  el("inverse").onclick = () => seek(Math.max(0, step - 1));
  el("execute").onclick = () => seek(gates.length);
  el("restore").onclick = () => seek(0);
  function report() {
    let outputs = [],
      recovered = 0;
    for (let v = 0; v < 256; v++) {
      let z = gates.reduce(apply, v);
      outputs.push(z);
      if (gates.reduceRight(apply, z) === v) recovered++;
    }
    return {
      format: "Epoch Machine / 8-bit / R0 least significant",
      initial,
      gates: gates.map(([k, a, b, t]) => ({
        gate: name[k],
        controls: [a, b].slice(0, k),
        target: t,
      })),
      outputs,
      recovered,
      distinct: new Set(outputs).size,
    };
  }
  el("verifyAll").onclick = async () => {
    let rev = revision,
      r = report(),
      h = await digest(r);
    if (rev === revision && page === "circuit")
      el("verdict").textContent =
        r.recovered +
        " / 256 inputs recovered · " +
        r.distinct +
        " distinct outputs\nSHA-256  " +
        h;
  };
  el("saveCircuit").onclick = async () => {
    let r = report();
    download("epoch-circuit", { report: r, sha256: await digest(r) });
  };
  mountProof(el("lab"), () => ({ gates, initial, revision }));
  reset();
};
