#!/bin/sh
set -eu
cp node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2 public/inter.woff2
cp node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2 public/mono.woff2
cp node_modules/solana-legacy/lib/index.iife.min.js public/sol.js
rustc --target wasm32-unknown-unknown --crate-type cdylib -C opt-level=3 -C strip=symbols runtime/sweep.rs -o public/sweep.wasm
cp runtime/node_modules/snarkjs/build/snarkjs.min.js public/prover.js
cp runtime/artifacts/circuit_js/circuit.wasm runtime/artifacts/epoch.zkey runtime/artifacts/vk.json runtime/circuit.circom public/
cp node_modules/@fontsource-variable/inter/LICENSE public/inter-license.txt
cp node_modules/@fontsource/ibm-plex-mono/LICENSE public/mono-license.txt
cp node_modules/solana-legacy/LICENSE public/sol-license.txt
cp LICENSE public/gpl.txt
