const crypto = require("node:crypto"),
  id = () => crypto.randomBytes(20).toString("hex");
const { gate } = require("./engine.cjs");
function verify({ seed, steps, start, values }) {
  const arr = Uint16Array.from(values);
  for (let i = steps - 1; i >= 0; i--) {
    const { t, a, b, type } = gate(i, seed);
    const control = type === 0 ? 0 : type === 1 ? 1 << a : (1 << a) | (1 << b);
    for (let j = 0; j < arr.length; j++)
      if ((arr[j] & control) === control) arr[j] ^= 1 << t;
  }
  return arr.every((v, i) => v === ((start + i) & 65535));
}
module.exports = async function dispatch(state, market, remote, path, d, base) {
  const peers = new Map(state.peers);
  let { job, invite, until } = state;
  function close() {
    until = 0;
    invite = null;
    for (const [k, p] of peers) if (p.remote) peers.delete(k);
  }
  function share() {
    if (!invite) {
      invite = base + id();
      until = Date.now() + 3600000;
    }
  }
  function send(data, code = 200) {
    return { data, code, state: { job, invite, until, peers: [...peers] } };
  }
  function sweep() {
    if (until && Date.now() > until) close();
    for (const [k, p] of peers)
      if (Date.now() - p.last > 60000) peers.delete(k);
    for (const s of job?.parts || [])
      if (
        !s.done &&
        !s.checking &&
        (!peers.has(s.owner) || Date.now() > s.expiry)
      )
        s.owner = null;
  }
  function status() {
    sweep();
    return {
      invite,
      until,
      workers: [...peers.values()].map((p) => ({
        name: p.name,
        remote: p.remote,
        offer: p.offer,
        wallet: p.wallet,
        rate: p.rate,
      })),
      job: job && {
        ...job,
        parts: job.parts.map(({ owner, lease, expiry, values, ...p }) => p),
      },
    };
  }

  sweep();
  if (remote && (!invite || d.token !== invite.split("#")[1]))
    return send({ error: "Invite closed or expired" }, 403);
  if (!remote) {
    if (
      ["/net/market", "/net/prepare", "/net/submit", "/net/check"].includes(
        path,
      )
    )
      return send(await market.handle(path, d));
    if (path === "/net/status") return send(status());
    if (path === "/net/share") {
      await share();
      return send(status());
    }
    if (path === "/net/close") {
      close();
      return send(status());
    }
    if (path === "/net/cancel") {
      market.finish(job);
      job = null;
      return send(status());
    }
    if (path === "/net/export" && job?.finished)
      return send({
        ...status().job,
        parts: job.parts.map(({ start, values, name, ms }) => ({
          start,
          values,
          name,
          ms,
        })),
      });
    if (path === "/net/start") {
      if (job && !job.finished) return send({ error: "Batch running" }, 409);
      if (!peers.size) return send({ error: "Join a worker first" }, 409);
      const { seed, start, count } = d;
      if (
        ![seed, start].every(
          (n) => Number.isInteger(n) && n >= 0 && n < 65536,
        ) ||
        ![4096, 16384, 65536].includes(count)
      )
        return send({}, 400);
      const next = {
        id: id(),
        started: Date.now(),
        seed,
        start,
        count,
        steps: 10000,
        rejected: 0,
        parts: Array.from({ length: count / 256 }, (_, i) => ({
          start: (start + i * 256) & 65535,
          len: 256,
        })),
      };
      if (d.offers) market.start(next, d, peers);
      else if (![...peers.values()].some((p) => !p.offer))
        return send({ error: "Join a volunteer worker first" }, 409);
      job = next;
      return send(status());
    }
  }
  if (path === "/net/join") {
    if (peers.size >= 16) return send({ error: "Worker limit reached" }, 429);
    const key = id();
    peers.set(key, {
      ...market.offer(d),
      name: (remote ? "Invited " : "Local ") + key.slice(0, 6),
      last: Date.now(),
      remote,
    });
    return send({ key, name: peers.get(key).name });
  }
  const p = peers.get(d.key);
  if (!p || p.remote !== remote)
    return send({ error: "Disconnected. Join again." }, 403);
  if (Date.now() - p.last > 18000 || d.lease) p.last = Date.now();
  if (path === "/net/earnings" && p.wallet)
    return send({ rows: market.earnings(p.wallet) });
  if (path === "/net/leave") {
    peers.delete(d.key);
    return send({});
  }
  if (path !== "/net/work") return send({}, 404);
  if (d.lease) {
    const j = job,
      s = j?.parts.find(
        (x) =>
          x.lease === d.lease && x.owner === d.key && !x.done && !x.checking,
      );
    if (!s) return send({ error: "Task cancelled or expired" }, 409);
    const { values, ms } = d;
    s.checking = true;
    const ok =
      Array.isArray(values) &&
      values.length === s.len &&
      values.every((v) => Number.isInteger(v) && v >= 0 && v < 65536) &&
      Number.isFinite(ms) &&
      ms >= 0 &&
      (await verify({ seed: j.seed, start: s.start, steps: j.steps, values }));
    s.checking = false;
    if (j !== job) return send({ error: "Batch cancelled" }, 409);
    if (!ok) {
      j.rejected++;
      s.owner = null;
      peers.delete(d.key);
      return send({ error: "Inverse check failed" }, 422);
    }
    if (j.offers) market.credit(j, p, s, values);
    s.done = true;
    s.name = p.name;
    s.values = values;
    s.ms = ms;
    if (j.parts.every((x) => x.done)) {
      j.finished = Date.now();
      j.digest = crypto
        .createHash("sha256")
        .update(
          JSON.stringify([
            j.seed,
            j.start,
            j.steps,
            j.parts.map((x) => x.values),
          ]),
        )
        .digest("hex");
      market.finish(j);
    }
  }
  if (
    !job ||
    job.finished ||
    (job.offers ? !job.offers.includes(p.offer) : !!p.offer) ||
    job.parts.some((s) => s.owner === d.key && !s.done)
  )
    return send({});
  const s = job.parts.find((x) => !x.done && !x.owner);
  if (!s) return send({});
  s.owner = d.key;
  s.lease = id();
  s.expiry = Date.now() + 60000;
  return send({
    task: {
      start: s.start,
      len: s.len,
      seed: job.seed,
      steps: job.steps,
      lease: s.lease,
    },
  });
};
