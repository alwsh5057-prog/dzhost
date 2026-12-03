#!/bin/sh
# Real-Docker smoke check (needs Docker + built runner images). Runs the API test with the real Docker runner:
# the "start" step launches an actual hardened container (with a fake Discord token; the bot code just prints and sleeps).
cd "$(dirname "$0")/../server" && SMOKE_DOCKER=1 node test/smoke.js
