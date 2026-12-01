#!/bin/bash
# Auftritt des Traktor-Assistenten im Browser prüfen. Voraussetzung: allinkl/test/start.sh. Bilder: Ordner AUS (Vorgabe ./_traktor).
set -euo pipefail
cd "$(dirname "$0")"
AUS=${AUS:-$PWD/_traktor}; mkdir -p "$AUS"
docker run --rm --network host --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp -e NODE_PATH=/home/pptruser/node_modules -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
  -v "$PWD/traktor_browser.cjs:/t/traktor_browser.cjs:ro" -v "$AUS:/aus" ghcr.io/puppeteer/puppeteer:23.11.1 node /t/traktor_browser.cjs
