#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1; then
  print 'Node.js 24 or newer is required to start Secret Santa.'
  read '?Press Enter to close.'
  exit 1
fi
if ! node -e 'if(Number(process.versions.node.split(".")[0])<24)process.exit(1)'; then
  print 'Please update Node.js to version 24 or newer.'
  read '?Press Enter to close.'
  exit 1
fi
SANTA_OPEN_BROWSER=1 node scripts/dev.mjs
