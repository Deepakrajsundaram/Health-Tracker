#!/bin/sh
set -eu
for f in js/app.js js/database/db.js js/modules/*.js; do node --check "$f"; done
echo "JavaScript syntax checks passed."
