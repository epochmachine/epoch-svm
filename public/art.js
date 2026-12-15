const art = document.querySelector("#art");
let markup =
  '<defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle r=".85" cx="1" cy="1" fill="#d1cfc7"/></pattern><radialGradient id="sh"><stop stop-opacity=".23"/><stop offset="1" stop-opacity="0"/></radialGradient></defs><rect width="700" height="570" fill="url(#dots)"/><ellipse cx="350" cy="456" rx="260" ry="99" fill="url(#sh)"/>';
function line(d, c = "#20201e", w = 1, attrs = "") {
  markup +=
    '<path d="' +
    d +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    w +
    '" ' +
    attrs +
    "/>";
}
function face(y, r, h, fill, left, right, edge = "#282922") {
  markup +=
    '<g transform="translate(350 ' +
    y +
    ')"><path d="M-' +
    r +
    " 0L0 " +
    r * 0.5 +
    "v" +
    h +
    "L-" +
    r +
    " " +
    h +
    'Z" fill="' +
    left +
    '" stroke="' +
    edge +
    '"/><path d="M' +
    r +
    " 0L0 " +
    r * 0.5 +
    "v" +
    h +
    "L" +
    r +
    " " +
    h +
    'Z" fill="' +
    right +
    '" stroke="' +
    edge +
    '"/><path d="M-' +
    r +
    " 0L0 " +
    -r * 0.5 +
    " " +
    r +
    " 0 0 " +
    r * 0.5 +
    'Z" fill="' +
    fill +
    '" stroke="' +
    edge +
    '" stroke-width="1.25"/></g>';
}
function plane(y) {
  markup += '<g transform="matrix(1 .5 -1 .5 350 ' + y + ')">';
}
function rect(x, y, w, h, color, stroke = "none") {
  markup +=
    '<rect x="' +
    x +
    '" y="' +
    y +
    '" width="' +
    w +
    '" height="' +
    h +
    '" fill="' +
    color +
    '" stroke="' +
    stroke +
    '"/>';
}
function end() {
  markup += "</g>";
}
for (let i of [-1, 1])
  for (let y of [175, 283, 390])
    line(
      "M0 " + (y + 175 * i) + "l700 " + -350 * i,
      "#bdbdb6",
      0.6,
      'stroke-dasharray="4 5"',
    );
for (let x of [130, 350, 570])
  line("M" + x + " 22v522", "#a3a39d", 0.75, 'stroke-dasharray="3 5"');
for (let x of [30, 670])
  for (let y of [30, 540]) line("M" + (x - 6) + " " + y + "h12m-6 -6v12");
for (let layer of [2, 1, 0]) {
  let y = 175 + layer * 108;
  if (layer !== 2) {
    for (let i of [-1, 1])
      for (let j = 0; j < 21; j++) {
        let x = 350 + i * (5 + j * 10),
          top = y + 119 - Math.abs(x - 350) / 2;
        line(
          "M" + x + " " + top + "v92",
          j % 5 ? "#8f908b" : "#171918",
          0.8,
          'stroke-dasharray="2 4"',
        );
        if (j % 3 === 1)
          line(
            "M" + x + " " + top + "v88",
            "#ff5014",
            2,
            'class="flow" stroke-dasharray="9 90"',
          );
      }
  }
  face(y, 220, 14, "#f3f2eccf", "#c8c8c2", "#858681");
  for (let sign of [-1, 1])
    for (let j = 1; j < 55; j++)
      line(
        "M" + (350 + sign * j * 4) + " " + (y + 111 - j * 2) + "v11",
        "#353631",
        0.65,
      );
  plane(y);
  for (let n of [214, 206, 142, 130])
    rect(-n / 2, -n / 2, n, n, "none", "#62635f");
  for (let i = 0; i < 4; i++) {
    markup += '<g transform="rotate(' + i * 90 + ')">';
    for (let j = -14; j <= 14; j++) {
      let off = j * 6;
      line(
        "M" +
          off +
          " -101v" +
          (10 + (Math.abs(j) % 4) * 3) +
          "l" +
          -j * 2 +
          " " +
          (10 + (Math.abs(j) % 4) * 2) +
          "V-42",
        j % 5 ? "#4f514e" : "#171711",
        j % 4 ? 0.8 : 1.8,
      );
      rect(off - 1.5, -102, 3, 5, "#363734");
    }
    rect(-99, -99, 9, 9, "#f7f7f2", "#282822");
    rect(-97, -97, 5, 5, "#252524");
    end();
  }
  end();
  if (layer === 1) {
    face(y - 20, 145, 20, "#ff682c", "#fc4906", "#b42e00", "#ad3007");
    plane(y - 20);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++)
        rect(
          -67 + i * 8.5,
          -67 + j * 8.5,
          7,
          7,
          (i + j) % 5 ? "#fa490a" : "#ff9764",
        );
    end();
  } else {
    face(y - 12, 112, 12, "#272925", "#111210", "#3a3c37");
    plane(y - 12);
    if (layer === 0) {
      rect(-50, -50, 100, 100, "none", "#8d8d86");
      markup +=
        '<text x="0" y="10" text-anchor="middle" style="font:600 38px m;letter-spacing:-2px" fill="#faf9f3">EM</text>';
      for (let i = 0; i < 16; i++)
        markup +=
          '<rect class="led" width="4" height="6" x="' +
          (i * 5.7 - 45) +
          '" y="34" fill="#ff5616"/>';
    }
    end();
  }
}
for (let [x, y, l] of [
  [144, 165, "01 / INPUT"],
  [562, 284, "02 / GATES"],
  [135, 396, "03 / STATE"],
]) {
  let sign = x < 350 ? -1 : 1;
  line("M" + x + " " + y + "l" + sign * 24 + " -27h" + sign * 87, "#24251e", 1);
  rect(x - 3, y - 3, 6, 6, "#ff510b");
  markup +=
    '<text x="' +
    (x + sign * 68) +
    '" y="' +
    (y - 35) +
    '" text-anchor="middle" style="font:11px c;letter-spacing:.3px">' +
    l +
    "</text>";
}
art.innerHTML = markup;
const leds = art.querySelectorAll(".led"),
  flows = art.querySelectorAll(".flow");
function renderArt(step) {
  flows.forEach((l, i) =>
    l.setAttribute("stroke-dashoffset", i * 17 - step / 8),
  );
  leds.forEach((l, i) =>
    l.setAttribute("fill", (value >> i) & 1 ? "#ff5916" : "#696965"),
  );
}
let waveSeed,
  heights = [];
function waveform() {
  const wave = $("#wave"),
    w = wave.clientWidth,
    h = wave.clientHeight;
  if (!w) return;
  if (wave.width !== w * 2 || wave.height !== h * 2) {
    wave.width = w * 2;
    wave.height = h * 2;
  }
  const ctx = wave.getContext("2d"),
    N = Math.floor(w / 4),
    key = [track.seed, track.initial, N].join();
  if (waveSeed !== key) {
    waveSeed = key;
    heights = [];
    let v = track.initial;
    for (let i = 0; i < N; i++) {
      let flips = 0;
      for (
        let j = Math.floor((i * 10000) / N);
        j < Math.floor(((i + 1) * 10000) / N);
        j++
      ) {
        let next = applyGate(v, j, track.seed);
        flips += next !== v;
        v = next;
      }
      heights.push(
        Math.min(0.96, Math.max(0.065, ((flips * N) / 10000 - 0.37) * 1.75)),
      );
    }
  }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, w, h);
  heights.forEach((height, i) => {
    let x = (i * w) / N;
    ctx.fillStyle = x < (w * pos) / 10000 ? "#292a26" : "#bdbfb6";
    ctx.fillRect(
      Math.floor(x),
      Math.round(((1 - height) * h) / 2),
      2,
      Math.ceil(h * height),
    );
  });
}
function timeline() {
  let w = Math.max(300, $("#graph").clientWidth),
    h = tracks.length * 68 + 66,
    x = (n) => 24 + ((w - 48) * n) / 10000,
    y = (i) => 65 + 68 * i,
    svg = '<svg viewBox="0 0 ' + w + " " + h + '">';
  for (let i = 0; i <= 4; i++)
    svg +=
      '<text text-anchor="middle" x="' +
      x(i * 2500) +
      '" y="23" fill="#6a6a61" style="font:10px c">' +
      i * 2500 +
      "</text>";
  tracks.forEach((t, i) => {
    let isFork = t.bit != null,
      X = x(t.fork),
      Y = y(i),
      C = i === active ? "#ef500e" : "#252623",
      src = y(t.parent),
      z = Math.min(40, (w - 24 - X) * 0.6);
    svg +=
      '<g data-idx="' +
      i +
      '"><path d="M24 ' +
      Y +
      "H" +
      (w - 24) +
      '" stroke="#a6a69e" stroke-dasharray="4 5"/><path fill="none" stroke="' +
      C +
      '" stroke-width="2.5" d="M' +
      X +
      " " +
      (isFork ? src : Y) +
      (isFork
        ? " C" +
          (X + z) +
          " " +
          src +
          " " +
          X +
          " " +
          Y +
          " " +
          (X + z) +
          " " +
          Y
        : "") +
      " H" +
      (w - 24) +
      '"/><circle cx="' +
      X +
      '" cy="' +
      (isFork ? src : Y) +
      '" r="5" fill="' +
      C +
      '"/><text x="24" y="' +
      (Y - 10) +
      '" style="font:12px c" fill="' +
      C +
      '">' +
      (i ? "T" + i : "Origin") +
      '</text><path d="M24 ' +
      Y +
      "H" +
      (w - 24) +
      '" stroke="transparent" stroke-width="22"/></g>';
  });
  $("#graph").innerHTML =
    svg +
    '<path id="cursor" stroke="#ef500e" stroke-width="1.5" d="M0 32V' +
    h +
    '"/></svg>';
  document.querySelectorAll("#graph g").forEach(
    (g) =>
      (g.onclick = () => {
        active = +g.dataset.idx;
        track = tracks[active];
        value = run(track.initial, 0, pos, track.seed);
        route();
      }),
  );
}
window.addEventListener("resize", () => {
  if (page === "branches") timeline();
  draw();
});
document.addEventListener("click", (e) => {
  if (e.target.closest("#graph svg") && !e.target.closest("g")) {
    const box = $("#graph svg").getBoundingClientRect();
    play(0);
    move(Math.round(((e.clientX - box.left - 24) / (box.width - 48)) * 10000));
  }
});
