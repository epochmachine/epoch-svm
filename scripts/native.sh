#!/bin/sh
set -eu
cd runtime
profile=debug
if [ "${1:-}" = linux ]; then
 export CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER=musl-gcc
 cargo build --locked --release --target x86_64-unknown-linux-musl
 profile=x86_64-unknown-linux-musl/release
else
 cargo build --locked
fi
install -m 755 "${CARGO_TARGET_DIR:-target}/$profile/epoch-runtime" epoch-runtime
