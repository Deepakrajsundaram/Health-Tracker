#!/bin/sh
set -eu
for file in js/app.js js/database/db.js js/modules/navigation.js js/modules/theme.js js/modules/dashboard.js sw.js; do
  node --check "$file"
done
printf 'All JavaScript syntax checks passed.\n'
