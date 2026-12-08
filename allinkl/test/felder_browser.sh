#!/bin/bash
# Felder aus Pratum im gemeinsamen Speicher (futterart, nv, Kreise) bleiben beim Speichern in Futter stehen.
# Voraussetzung: allinkl/test/start.sh (Prüfstand, Pratum wird aus ~/git/agff-app-pratum/public eingebunden; anderer Ort: PRATUM_PUBLIC).
set -euo pipefail
cd "$(dirname "$0")"
docker run --rm --network host --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp -e NODE_PATH=/home/pptruser/node_modules -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
  -v "$PWD/felder_browser.cjs:/t/felder_browser.cjs:ro" ghcr.io/puppeteer/puppeteer:23.11.1 node /t/felder_browser.cjs
