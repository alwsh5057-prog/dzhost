#!/bin/sh
set -e
cd /app
mkdir -p "$HOME"
ENTRY="${DZ_ENTRY:-main.py}"
export PYTHONPATH="/app/.deps:$PYTHONPATH"
if [ -f requirements.txt ]; then
  SUM=$(sha256sum requirements.txt | cut -d' ' -f1)
  if [ "$(cat "$HOME/.dz-sum" 2>/dev/null)" != "$SUM" ]; then
    echo "[dzhost] installing dependencies..."
    pip install --target /app/.deps -r requirements.txt
    echo "$SUM" > "$HOME/.dz-sum"
  fi
fi
if [ ! -f "$ENTRY" ]; then echo "[dzhost] Error: entry file '$ENTRY' not found"; exit 2; fi
echo "[dzhost] starting $ENTRY"
exec python -u "$ENTRY"
