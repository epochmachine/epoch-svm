const { test } = require("node:test");
const assert = require("node:assert/strict");
const handler = require("../api/backend.js");
const { readRoom } = require("../session.cjs");
async function request(headers = {}, body = {}, url = "/net/session") {
  const res = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.code = code;
      return this;
    },
    json(value) {
      this.body = value;
    },
  };
  await handler(
    {
      url,
      query: {},
      method: "POST",
      headers: {
        host: "epoch.test",
        origin: "https://epoch.test",
        "x-epoch-client": "1",
        ...headers,
      },
      body,
    },
    res,
  );
  return res;
}
test("server issues an opaque host-only cookie, never a body credential", async () => {
  const res = await request();
  assert.equal(res.code, 200);
  assert.deepEqual(res.body, { ready: true });
  assert.match(
    res.headers["Set-Cookie"],
    /^__Host-epoch-room=[a-f0-9]{64}; Secure; HttpOnly; SameSite=Strict; Path=\//,
  );
  const cookie = res.headers["Set-Cookie"].split(";")[0];
  assert.equal(readRoom({ headers: { cookie: cookie + "; " + cookie } }), null);
  assert.equal(
    (await request({ cookie }, { legacy: "d".repeat(64) })).headers[
      "Set-Cookie"
    ],
    res.headers["Set-Cookie"],
  );
});
test("migrate an existing room and block malformed tokens", async () => {
  const legacy = "c".repeat(64);
  const result = await request({}, { legacy });
  assert.equal(
    readRoom({ headers: { cookie: result.headers["Set-Cookie"] } }),
    legacy,
  );
  assert.equal((await request({}, { legacy: "x; Path=/" })).code, 400);
});
test("reject cross-origin, missing client header and legacy header-only access", async () => {
  for (const headers of [
    { origin: "https://other.test" },
    { "sec-fetch-site": "cross-site" },
    { "x-epoch-client": undefined },
  ]) {
    const res = await request(headers);
    assert.equal(res.code, 403);
    assert.equal(res.headers["Set-Cookie"], undefined);
  }
  assert.equal(
    (await request({ "x-epoch-room": "e".repeat(64) }, {}, "/net/status")).code,
    401,
  );
});
test("a forged sweep cannot receive work credit", async () => {
  const dispatch = require("../dispatch.cjs");
  const market = {
    offer: () => ({}),
    credit: () => assert.fail("invalid output credited"),
  };
  let state = {};
  async function send(path, body) {
    const r = await dispatch(state, market, false, "/net/" + path, body);
    state = r.state;
    return r;
  }
  const { key } = (await send("join", {})).data;
  await send("start", { seed: 7, start: 0, count: 4096 });
  const { task } = (await send("work", { key })).data;
  const result = await send("work", {
    key,
    lease: task.lease,
    ms: 2,
    values: Array(task.len).fill(0),
  });
  assert.equal(result.code, 422);
  assert.equal(state.job.rejected, 1);
  assert.equal(state.peers.length, 0);
});
