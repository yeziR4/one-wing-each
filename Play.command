#!/bin/bash
cd "$(dirname "$0")" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! node -e "process.exit(+process.versions.node.split('.')[0] >= 20 ? 0 : 1)" 2>/dev/null; then
  echo 'Install Node.js 24 LTS for Apple Silicon at https://nodejs.org/ and reopen Play.command.'
  read -r -p "Press Return to finish."
  exit 1
fi
if [ ! -f node_modules/@smartspectra/node-sdk/package.json ]; then
  echo 'Installing SmartSpectra for the first launch. This may take a few minutes.'
  npm ci --no-fund --no-audit || { read -r -p "Install failed. Press Return to finish."; exit 1; }
fi
node server.mjs --open || read -r -p "Press Return to finish."
