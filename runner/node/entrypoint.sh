#!/bin/sh
# Runs inside the bot container as an unprivileged user. /app is the bot's code dir; HOME=/app/.home.
set -e
cd /app
mkdir -p "$HOME" 
export npm_config_cache="$HOME/.npm" npm_config_update_notifier=false
ENTRY="${DZ_ENTRY:-index.js}"
if [ -f package.json ]; then
  SUM=$(sha256sum package.json $(ls package-lock.json 2>/dev/null) | sha256sum | cut -d' ' -f1)
  if [ ! -d node_modules ] || [ "$(cat "$HOME/.dz-sum" 2>/dev/null)" != "$SUM" ]; then
    echo "[dzhost] installing dependencies..."
    npm install --omit=dev --no-audit --no-fund
    echo "$SUM" > "$HOME/.dz-sum"
  fi
fi
if [ ! -f "$ENTRY" ]; then echo "[dzhost] Error: entry file '$ENTRY' not found"; exit 2; fi
echo "[dzhost] starting $ENTRY"
exec node "$ENTRY"
