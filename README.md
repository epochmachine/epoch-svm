# Epoch Machine

[![Build and verification](https://github.com/epochmachine/epoch-svm/actions/workflows/verify.yml/badge.svg)](https://github.com/epochmachine/epoch-svm/actions/workflows/verify.yml)

Replay a signed Solana transfer, restore the original accounts, and run it again. Compare the two executions down to the balances, fee and transaction metadata.

[Live explorer](https://epochmachine.live/) · [Recorded slot 481840064](https://explorer.solana.com/block/481840064) · [Security boundaries](SECURITY.md)

[![Solana mainnet receipt](https://github.com/epochmachine/epoch-svm/actions/workflows/mainnet.yml/badge.svg)](https://github.com/epochmachine/epoch-svm/actions/workflows/mainnet.yml)

## Verify the eight transfers without trusting the website

The [published replay receipt](evidence/slot-481840064.json) covers eight selected transfers from [finalized slot 481840064](https://explorer.solana.com/block/481840064). Check it with Node 24 alone. No installation of project dependencies, API key, wallet or Epoch server is required.

```sh
git clone https://github.com/epochmachine/epoch-svm.git
cd epoch-svm
node scripts/mainnet-check.cjs
```

The [standalone checker](scripts/mainnet-check.cjs) reads the block from Solana's public mainnet RPC twice, once as decoded JSON and once as base64. It checks the pinned block hash, wire bytes, transaction indexes, account keys, signatures, pre- and post-balances, fees and compute units. A missing or rate-limited response fails the check. Both reads rely on the same upstream provider.

The [build workflow](.github/workflows/verify.yml) recreates the receipt from Rust in serial and parallel and requires a byte-for-byte match. The [mainnet workflow](.github/workflows/mainnet.yml) checks the published values against chain data. [Test results and build provenance](https://github.com/epochmachine/epoch-svm/actions/runs/49589558839) are public. These checks cover the selected transactions only. They do not verify the whole block, prove deployment identity or constitute an external audit.

## Check the live runtime

[Open the SVM Runtime](https://epochmachine.live/#runtime) and select recorded slot **481840064**. Run it with one worker and then four. All eight transfers should match across eight serial rounds and two parallel rounds.

Every main-branch push runs a [live comparison](scripts/live-replay.cjs) against a newly built Rust worker. The [GitHub Actions summary](https://github.com/epochmachine/epoch-svm/actions/workflows/verify.yml) shows the matched transaction count for both configurations. The [previous verified build](https://github.com/epochmachine/epoch-svm/actions/runs/49588270600) covers the offline suite and build provenance.

After the local build, run these commands to reproduce the comparison. The second command sends two recorded replay requests to the public site. Neither requires a wallet.

```sh
node scripts/evidence.cjs
node scripts/live-replay.cjs
```

The comparison checks transaction indexes, signatures, fees, compute units and resulting balances. It ignores wall-clock timings and completion order. It does not establish deployed binary identity, real payment delivery, or safety for every slot.

## Review the implementation

The [verification workflow](.github/workflows/verify.yml) builds the native runtime and circuit, runs the [test suite](test) without a wallet or credentials, then audits the Node dependencies. Review the [server packages](package.json), [proof packages](runtime/package.json) and [Rust dependencies](runtime/Cargo.toml) directly.

The [room tests](test/session.test.cjs) check origin enforcement, credential migration and rejection of forged worker output. The [RPC tests](test/rpc.test.cjs) cover missing configuration and endpoint integrity. See [security boundaries](SECURITY.md) before using real funds.

## Verify the Rust worker

The [Rust source](runtime/src/main.rs) is compiled from the [locked dependency graph](runtime/Cargo.lock) on Ubuntu. The [workflow](.github/workflows/verify.yml) runs the tests against that exact executable. The [evidence script](scripts/evidence.cjs) then compares the transaction signatures, post-balances, fees and compute units from one and four workers.

Download the **replay-linux-x64** artifact from a successful main-branch push in [Actions](https://github.com/epochmachine/epoch-svm/actions/workflows/verify.yml). Unzip it and run these checks from the extracted directory with GitHub CLI and GNU coreutils.

```sh
gh attestation verify SHA256SUMS --repo epochmachine/epoch-svm --source-ref refs/heads/main
sha256sum -c SHA256SUMS
cat commit.txt
```

Check the attested source revision against the commit you intend to inspect. The artifact is a Linux test build retained for 30 days. The attestation identifies its origin. It does not certify deployment equivalence or independent security review. To compare locally, run `node scripts/evidence.cjs` after the build and compare the resulting replay.json with the artifact. Timing fields are deliberately excluded.

## Follow one transaction

1. Inspect the first entry in [the eight recorded transfers](runtime/tasks.json). It includes the slot, transaction index, signature, wire bytes and account balances in lamports.
2. The [coordinator](runtime/coordinator.cjs) groups transactions into waves. Concurrent reads can share a wave. Writes wait for earlier reads and writes to the same account.
3. A [worker process](runtime/worker.cjs) passes each transfer to the [Rust executor](runtime/src/main.rs). LiteSVM verifies its signature. The executor checks the static account list and restores writable balances from the recording.
4. The executor clones the VM, executes the transfer, then restores the clone. It checks that the signature has disappeared from VM history and that the original accounts match. It executes again and compares both runs.
5. The coordinator compares the returned signature, fee and balances with the recording. Try changing a fee or a signature in a temporary fixture to see rejection in [the replay tests](test/core.test.cjs).

Each worker starts with a separate historical snapshot. The scheduler measures parallel replay of supported transfers. It does not reproduce an entire validator bank or undo an on-chain transaction. The RPC is trusted for historical balances.

## Run locally

Use Node.js 24, npm, stable Rust with Cargo and rustup, a C toolchain, OpenSSL and a POSIX shell. The first build downloads locked dependencies and performs a local proof setup. No RPC key, wallet, or hosted database is needed for the tests.

```sh
git clone https://github.com/epochmachine/epoch-svm.git
cd epoch-svm
rustup target add wasm32-unknown-unknown
sh scripts/check.sh
npm start
```

Open [the offline viewer](http://127.0.0.1:8917/). It serves the browser tools and recorded replay. Live lookups, shared rooms and payouts require the hosted API. To inspect the replay without the UI, run this in a second shell.

```sh
curl -fsS -X POST -H 'Origin: http://127.0.0.1:8917' \
  'http://127.0.0.1:8917/execute?source=recorded&workers=4'
```

Expect eight results with `ok: true`. Timing depends on hardware. Run `npm test` to repeat the checks without regenerating keys.

## What else runs here?

| Component | Implementation | Independent check |
| --- | --- | --- |
| Reversible gates | [JS reference](engine.cjs), [Rust/WASM sweep](runtime/sweep.rs) | [All 65,536 inputs round-trip and a WASM batch matches JS](test/core.test.cjs) |
| Solana history | [Slot parsing](slot.cjs), [wallet and token lookups](chain.cjs) | Compare signatures and slot data with an independent RPC |
| Browser compute | [Room persistence](cloud.cjs), [task dispatch and reverse checks](dispatch.cjs) | Inspect the worker values against the scalar reference |
| SOL settlement | [Quote creation, signed message checks and reconciliation](market.cjs) | [Offline payment tests](test/payment.test.cjs) use ephemeral keys and mocked RPC responses |
| Groth16 | [Circom circuit](runtime/circuit.circom), [proof UI](public/runtime.js) | [Change the public result bit and verify rejection](test/proof.test.cjs) |

The proof circuit covers 28 public gate instructions on an 8-bit private input, two Poseidon commitments and a public output bit. It is separate from the 16-bit sweep and Solana replay. Setup uses local randomness. Keep the matching verification key for each proof. A fresh build produces a different key. This setup is for experimentation.

## Hosting

The Vercel entry point is [api/backend.js](api/backend.js). Configure a server-only `HELIUS_API_KEY` and attach private Vercel Blob storage with `BLOB_READ_WRITE_TOKEN`. Never put either credential in public files. Use Node 24 and a Linux x86-64 build host with musl-tools installed.

```sh
rustup target add wasm32-unknown-unknown x86_64-unknown-linux-musl
npm ci --ignore-scripts
npm run proofs
npm run assets
sh scripts/native.sh linux
npm test
```

Deploy the prepared directory using the Vercel CLI. The CLI upload must include the executable at `runtime/epoch-runtime` and generated assets under `public/`. A bare Git import lacks these artifacts. Keep the build host and serverless CPU architecture aligned. Protect your RPC quota and enforce request limits before exposing a new instance.

## Development

[Contributing](CONTRIBUTING.md) · [License](LICENSE) · [Dependency notices](THIRD_PARTY.md)

This repository starts with the source import of the existing application. Commit dates reflect the import and subsequent work. There is no reconstructed development history.

## $EPOCH staking and premium replay

[Flywheel dashboard](https://epochmachine.live/#flywheel) · [Solana mainnet program](https://explorer.solana.com/address/D6WPXTtyZqDdcDASCYTQzE5ZJaURjhhvtnf4udKWg5xW)

The program in `lock/src/lib.rs` holds SPL tokens in wallet-specific vaults. Requesting withdrawal ends active stake immediately and starts a seven-day cooldown for the whole position. The program is upgradeable and has not been independently audited. The browser applies the replay limits. Staking does not pay yield.

For a completed, paid sweep with up to two worker wallets, the browser recomputes the digest before offering an optional 0.01 SOL receipt. The transaction spends 0.005 SOL on a Raydium buyback, burns the quoted minimum, pays workers 0.003 SOL by task count and sends 0.002 SOL to the treasury. Excess tokens stay with the buyer. Network fees and possible account rent are extra. The dashboard checks matching receipts in the latest 20 marker transactions.

### Reproduce the staking checks

From the repository root with Node dependencies installed, Rust and cargo-build-sbf 3.1.10 available, run

```sh
(cd lock && cargo build-sbf --arch v3 --tools-version v1.57)
shasum -a 256 lock/target/deploy/epoch_lock.so
node lock/check/fixture.cjs | cargo run --locked --manifest-path lock/check/Cargo.toml
npm test
```

The deployed binary's SHA-256 is `c1ebcf600589bf95bebd238a7033fe3bf83af3ca25ea64dfe3bae1d7f9c35d47`. The lifecycle test uses disposable local accounts in LiteSVM. It does not submit transactions.

### [Parallel Universe Lab](https://epochmachine.live/#universes)

Run 16, 64 or 256 reversible paths in browser workers. Each path starts with the same 16-bit input and seed. At checkpoint i (one-based), a set decision bit toggles register i−1. Path zero leaves every register unchanged at the forks. Inspect checkpoint differences, then export a single sweep and re-import it to recompute all paths and the SHA-256 digest. A receipt is reproducible local evidence, not a signature or an on-chain proof.

Observer runs one sweep. The optional Phantom stake lookup sets local batch limits of 4, 12 or 24 sweeps for Operator, Architect or Validator. These are browser UI limits, not server-enforced quotas. Seeds increment modulo 65536. No paid jobs or wallet transactions are submitted.
