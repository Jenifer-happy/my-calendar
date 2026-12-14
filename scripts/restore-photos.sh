#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p content/photos
# Rebuild the local cache from the pinned public IDs, without updating the index.
node -e '
  const rows = require("./original/captured-days.json")
  for (const id of new Set(rows.map(row => row[1]))) {
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw Error("Invalid photo ID")
    console.log(id)
  }
' | xargs -n 1 -P 4 bash scripts/cache-photo.sh
