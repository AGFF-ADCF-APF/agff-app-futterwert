#!/bin/bash
# Futter und Pratum unter derselben Adresse: Daten der anderen App überstehen Laden, Speichern, Löschen und Wiederherstellen.
# Voraussetzung: allinkl/test/start.sh (Prüfstand, Pratum wird aus ~/git/agff-app-pratum/public eingebunden; anderer Ort: PRATUM_PUBLIC).
set -euo pipefail
cd "$(dirname "$0")"
curl -sf -o /dev/null http://127.0.0.1:5097/pratum/index.html || { echo "Pratum fehlt im Prüfstand (allinkl/test/start.sh neu starten)."; exit 1; }
docker run --rm --network host --ipc=host -u "$(id -u):$(id -g)" -e HOME=/tmp -e NODE_PATH=/home/pptruser/node_modules -e PUPPETEER_CACHE_DIR=/home/pptruser/.cache/puppeteer \
  -v "$PWD/gemeinsam_browser.cjs:/t/gemeinsam_browser.cjs:ro" ghcr.io/puppeteer/puppeteer:23.11.1 node /t/gemeinsam_browser.cjs
