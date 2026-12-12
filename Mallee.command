#!/bin/zsh
set -eu
cd "${0:A:h}"
app="$PWD/Mallee.app"
if [[ ! -d "$app" ]]; then
  app="$PWD/harness/apps/desktop/.desktop-build/targets/mac-arm64/unsigned-artifacts/mac-arm64/Mallee.app"
fi
node="$app/Contents/Resources/runtime/primary-runtime/dependencies/node/bin/node"
if [[ ! -x "$node" ]]; then
  print -u2 "Build the Apple Silicon package first with npm run build:desktop."
  exit 1
fi
exec "$node" ./start-apple.mjs "$app"
