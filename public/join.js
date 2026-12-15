const token = location.hash.slice(1),
  button = document.querySelector("#join"),
  label = document.querySelector("#running");
let current;
const get = (id) => document.getElementById(id);
get("mode").onchange = () =>
  (get("rates").hidden = get("mode").value !== "paid");
get("rate").oninput = () =>
  (get("rateSol").textContent = Number(get("rate").value) / 1e9 + " SOL");
async function income(s) {
  try {
    const { rows } = await api("earnings", { key: s.key });
    if (current !== s) return;
    const amount = (paid) =>
      rows
        .filter((r) => (r.state === "paid") === paid)
        .reduce((n, r) => n + r.amount, 0) / 1e9;
    get("earnings").textContent =
      "Outstanding " +
      amount(false) +
      " SOL · Finalized " +
      amount(true) +
      " SOL";
    for (const r of rows) {
      const entry = document.createElement("div");
      entry.textContent =
        r.id.slice(0, 10) +
        " · " +
        r.tasks +
        " tasks · " +
        r.amount / 1e9 +
        " SOL · " +
        r.state +
        " ";
      if (r.signature) {
        const link = document.createElement("a");
        link.href = "https://explorer.solana.com/tx/" + r.signature;
        link.target = "_blank";
        link.rel = "noopener";
        link.textContent = "View payment";
        entry.append(link);
      }
      get("earnings").append(entry);
    }
  } catch {}
}
async function api(path, data) {
  const r = await fetch("/net/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Epoch-Room": localStorage.epochRoom,
    },
    body: JSON.stringify({ ...data, token }),
    keepalive: path === "leave",
  });
  const obj = await r.json();
  if (!r.ok) throw Error(obj.error || "Connection lost");
  return obj;
}
function stop(msg = "Stopped") {
  const s = current;
  current = null;
  if (s) {
    clearInterval(s.refresh);
    get("workerTerms").hidden = false;
    clearTimeout(s.timer);
    s.worker.terminate();
    if (s.key) api("leave", { key: s.key }).catch(() => {});
  }
  button.textContent = "Start worker";
  label.textContent = msg;
}
async function poll(s, result = {}) {
  if (current !== s) return;
  try {
    const { task } = await api("work", { key: s.key, ...result });
    if (current !== s) return;
    if (result.values) s.total += result.values.length;
    label.textContent =
      s.total.toLocaleString() +
      " verified inputs · " +
      (task ? "Running from " + task.start : "Waiting for work");
    if (!task) {
      s.timer = setTimeout(() => poll(s), 2000);
      return;
    }
    s.worker.onmessage = (e) =>
      e.data.error
        ? stop("WebAssembly unavailable")
        : poll(s, { ...e.data, lease: task.lease });
    s.worker.postMessage(task);
  } catch (e) {
    if (current === s) stop(e.message);
  }
}
button.onclick = async () => {
  if (current) return stop();
  const s = (current = { worker: new Worker("/sweep-worker.js"), total: 0 });
  button.textContent = "Stop worker";
  s.worker.onerror = () => {
    if (current === s) stop("Worker failed to load");
  };
  try {
    const paid = get("mode").value === "paid";
    get("workerTerms").hidden = true;
    get("earnings").textContent = "";
    const { key, name } = await api(
      "join",
      paid
        ? {
            paid,
            wallet: get("address").value.trim(),
            rate: get("rate").valueAsNumber,
          }
        : {},
    );
    if (current !== s) return await api("leave", { key });
    s.key = key;
    if (paid) {
      income(s);
      s.refresh = setInterval(() => income(s), 6500);
    }
    document.querySelector("#identity").textContent = name;
    poll(s);
  } catch (e) {
    if (current === s) stop(e.message);
  }
};
window.addEventListener("pagehide", () => stop());
