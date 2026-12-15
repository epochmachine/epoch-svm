#!/bin/sh
set -eu
npm ci --ignore-scripts
npm run native
npm run proofs
npm run assets
npm test
npm audit
(cd runtime && npm audit)
