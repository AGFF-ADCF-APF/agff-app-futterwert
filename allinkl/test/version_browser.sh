#!/bin/bash
# Stand der Software «v 2.0.0-beta.1 #abc1234» auf der Seite «Daten & Datenschutz».
# Voraussetzung: allinkl/test/start.sh; mit COMMIT=<sha> gestartet → ERWARTET=<7 Zeichen> mitgeben, sonst leer.
set -euo pipefail
cd "$(dirname "$0")"
docker run --rm --network host --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp -e NODE_PATH=/home/pptruser/node_modules -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
  -e ERWARTET="${ERWARTET:-}" -v "$PWD/version_browser.cjs:/t/version_browser.cjs:ro" ghcr.io/puppeteer/puppeteer:23.11.1 node /t/version_browser.cjs
