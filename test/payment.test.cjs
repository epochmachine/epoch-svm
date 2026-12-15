process.env.HELIUS_API_KEY = "offline-fixture";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { Keypair, Transaction, SystemInstruction } = require("solana-legacy");
test("signatures bind the quoted provider and amount across requests", async (t) => {
  const buyer = Keypair.generate(),
    provider = Keypair.generate().publicKey.toBase58();
  const replies = {
    getGenesisHash: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d",
    getLatestBlockhash: {
      value: {
        blockhash: Keypair.generate().publicKey.toBase58(),
        lastValidBlockHeight: 123,
      },
    },
    getFeeForMessage: { value: 5000 },
    simulateTransaction: { value: { err: null } },
  };
  t.mock.method(globalThis, "fetch", async (_, options) => {
    const { method } = JSON.parse(options.body);
    assert.ok(Object.hasOwn(replies, method), method);
    return Response.json({ result: replies[method] });
  });
  const ledger = require("../market.cjs");
  const db = ledger({});
  const peer = db.offer({ wallet: provider, paid: true, rate: 13 });
  const job = {
    id: "receipt",
    parts: [{}],
    started: 1,
    seed: 3,
    start: 0,
    count: 1,
  };
  db.start(job, { offers: [peer.offer], cap: 13 }, new Map([["peer", peer]]));
  db.credit(job, peer, { start: 0 }, [123]);
  db.finish({ ...job, finished: true, digest: "example" });
  const { wire } = await db.handle("/net/prepare", {
    id: job.id,
    payer: buyer.publicKey.toBase58(),
  });
  const snapshot = db.snapshot();
  const next = ledger(JSON.parse(JSON.stringify(snapshot)));
  db.close();
  t.after(() => next.close());
  function sign(mutate) {
    const tx = Transaction.from(Buffer.from(wire, "base64"));
    const ix = tx.instructions[0];
    const transfer = SystemInstruction.decodeTransfer(ix);
    assert.equal(transfer.lamports, 13n);
    assert.equal(transfer.toPubkey.toBase58(), provider);
    mutate(ix);
    tx.sign(buyer);
    return { id: job.id, wire: tx.serialize().toString("base64") };
  }
  assert.throws(
    () => next.record(sign((ix) => ix.data[4]++)),
    /details changed/,
  );
  assert.throws(
    () =>
      next.record(
        sign((ix) => (ix.keys[1].pubkey = Keypair.generate().publicKey)),
      ),
    /details changed/,
  );
  const original = sign(() => {});
  next.record(original);
  assert.equal(next.earnings(provider)[0].state, "pending");
  assert.throws(() => next.record(original), /details changed/);

  await t.test(
    "persist before broadcast and recover a lost RPC response without a second transfer",
    async () => {
      const net = require("../cloud.cjs");
      const { gzipSync, gunzipSync } = require("node:zlib");
      let bytes = gzipSync(JSON.stringify(snapshot)),
        version = 1,
        offline = true,
        attempts = 0;
      const read = () => JSON.parse(gunzipSync(bytes));
      const store = {
        async get() {
          return { stream: bytes, blob: { etag: String(version) } };
        },
        async put(key, body, opts) {
          assert.equal(opts.access, "private");
          assert.equal(opts.ifMatch, String(version));
          if (offline) throw Error("storage unavailable");
          bytes = body;
          version++;
        },
      };
      async function request(route, data) {
        const res = {
          status(code) {
            this.code = code;
            return this;
          },
          json(x) {
            this.data = x;
            return this;
          },
        };
        return net(
          "/net/" + route,
          data,
          {
            headers: {
              host: "epoch.test",
              cookie: "__Host-epoch-room=" + "a".repeat(64),
            },
          },
          res,
          store,
        );
      }
      replies.getSignatureStatuses = { value: [null] };
      replies.getBlockHeight = 100;
      Object.defineProperty(replies, "sendTransaction", {
        get() {
          attempts++;
          const pending = read().orders[0];
          assert.equal(pending[2], "pending");
          assert.equal(pending[6], original.wire);
          throw Error("response lost");
        },
      });
      await assert.rejects(request("submit", original), /storage unavailable/);
      assert.equal(attempts, 0);
      offline = false;
      await assert.rejects(request("submit", original), /response lost/);
      assert.equal(attempts, 1);
      assert.equal((await request("submit", original)).code, 400);
      replies.getSignatureStatuses = {
        value: [{ confirmationStatus: "finalized", err: null }],
      };
      const settled = await request("check", { id: job.id });
      assert.equal(settled.data.state, "paid");
      assert.equal(read().orders[0][2], "paid");
      assert.equal(read().orders[0][6], null);
      assert.equal(attempts, 1);
    },
  );
});
