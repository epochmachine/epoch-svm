# Contributing

Run the clean build in the README first. Include the Node and Rust versions, expected result and a minimal reproduction with changes. Use public signatures or synthetic fixtures only.

For gate changes, check both the scalar and WASM paths. For scheduling changes, include overlapping reads and writes. For settlement changes, test modified recipients and duplicate approvals with mocked RPC. Keep generated proofs, binaries, private room data and credentials out of Git.

Run npm test before submitting a pull request. Report sensitive issues following SECURITY.md.
