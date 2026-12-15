const storage = require("@vercel/blob"),
  { gzipSync, gunzipSync } = require("node:zlib"),
  { createHash } = require("node:crypto");
const ledger = require("./market.cjs"),
  dispatch = require("./dispatch.cjs");
const hash = (x) => createHash("sha256").update(x).digest("hex");
module.exports = async function net(path, d, req, res, store = storage) {
  const { get, put } = store;
  const remote = !!d.token;
  const auth = require("./session.cjs").readRoom(req);
  if (
    !/^[a-f0-9]{64}$/.test(auth) ||
    (remote && !/^[a-f0-9]{64}\.[a-f0-9]{40}$/.test(d.token))
  )
    return res.status(403).json({ error: "Open a valid worker link." });
  const room = remote ? d.token.slice(0, 64) : hash(auth);
  const key = "rooms/v1/" + room + ".gz";
  const base = "https://" + req.headers.host + "/join#" + room + ".";
  for (let attempt = 0; attempt < 10; attempt++) {
    const obj = await get(key, {
      access: "private",
      useCache: false,
      headers: { "accept-encoding": "identity" },
    });
    const before = obj
      ? gunzipSync(
          Buffer.from(await new Response(obj.stream).arrayBuffer()),
        ).toString()
      : "{}";
    const state = JSON.parse(before);
    if (remote && !obj)
      return res.status(403).json({ error: "Invite expired." });
    const db = ledger(state);
    try {
      let out;
      if (path === "/net/submit" && !remote) {
        db.record(d);
        out = { code: 200, state, data: { state: "pending" } };
      } else out = await dispatch(state, db, remote, path, d, base);
      const after = JSON.stringify({ ...out.state, ...db.snapshot() });
      const read = [
        "/net/status",
        "/net/export",
        "/net/market",
        "/net/earnings",
      ].includes(path);
      if (
        !read &&
        after !== before &&
        (obj || path === "/net/join" || path === "/net/share")
      ) {
        try {
          await put(key, gzipSync(after), {
            access: "private",
            addRandomSuffix: false,
            allowOverwrite: !!obj,
            ...(obj ? { ifMatch: obj.blob.etag.replace(/^W\//, "") } : {}),
            contentType: "application/octet-stream",
          });
        } catch (e) {
          if (
            !/precondition|already exists|condition|etag/i.test(
              e.name + " " + e.message,
            )
          )
            throw e;
          await new Promise((r) => setTimeout(r, 50 + Math.random() * 200));
          continue;
        }
      }
      if (path === "/net/submit" && !remote) await db.reconcile(d.id, true);
      return res.status(out.code).json(out.data);
    } catch (e) {
      if (
        /^(Select |Worker went|Budget |Enter a valid|Choose a buyer|Preflight failed|Signature or|Payment already|No outstanding|Mainnet RPC|Fee unavailable|Unknown order)/.test(
          e.message,
        )
      )
        return res.status(400).json({ error: e.message.split("https")[0] });
      throw e;
    } finally {
      db.close();
    }
  }
  return res.status(409).json({ error: "Busy. Retry in a moment." });
};
