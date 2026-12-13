#!/bin/sh
set -eu
for f in js/app.js js/database/*.js js/modules/*.js js/parsers/*.js; do
  node --check "$f"
done
node tests/parser-regression.mjs
echo "JavaScript syntax and fixture regression checks passed."
