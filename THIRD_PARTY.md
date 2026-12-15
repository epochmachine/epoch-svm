# Source and dependency notes

Epoch Machine is distributed under GPL-3.0-only. Dependencies retain their own licenses. See the [Node lock](package-lock.json), [proof toolchain lock](runtime/package-lock.json) and [Cargo lock](runtime/Cargo.lock) for exact versions and checksums.

* [LiteSVM](https://github.com/LiteSVM/litesvm) supplies the Solana runtime. This project implements input capture, scheduling, checkpoint checks and browser inspection.
* [Solana web3.js](https://github.com/solana-foundation/solana-web3.js) supplies transaction codecs and signature checks. The local npm alias is solana-legacy.
* [Circom](https://github.com/iden3/circom), [circomlib](https://github.com/iden3/circomlib) and [snarkjs](https://github.com/iden3/snarkjs) provide the proof toolchain. The gate circuit is in runtime/circuit.circom.
* [Fontsource](https://github.com/fontsource/fontsource) supplies Inter and IBM Plex Mono. The asset script copies the font and wallet library notices alongside generated assets.
* The JSON fixtures and example addresses are public Solana records. The fixtures are recorded inputs, independent of the current live network state.
