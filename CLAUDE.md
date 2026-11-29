# agff-app-futterwert (Futterbeurteilung)
**Zweck:** Raufutter beurteilen nach AGFF K3 mit Nährwertschätzung, Rationscheck, Kursen. v2 live app.graswachstum.ch/futter
(PHP-Port, all-inkl), dev dev-app.graswachstum.ch/futter; v1 und alte v2-Kopie auf apps.graswachstum.ch/futter (Flask,
Heimserver). Repo öffentlich. Kein Grav-Projekt; Datenschutz, Deploy, Pushes und Commits nach `~/git/CLAUDE.md`.

**Einstiegspunkte**
- `static/v2/app.js` SPA ohne Build (Hash-Routen); `static/v2/*.js` Module (`k3.js`, `konto.js`, `kurs.js`)
- `allinkl/public/index.php`, `allinkl/lib/*.php` PHP-Port; `allinkl/README.md`, `docs/PORTIERUNG-ALL-INKL.md`
- `app.py` + `templates/` v1 (Flask); `v2_*.py` Flask-Referenz der v2-API

**Befehle**
- `allinkl/test/start.sh` → PHP http://127.0.0.1:5097/futter/, Flask-Referenz :5098 (startet mit leeren Datenbanken)
- `python3 -I allinkl/test/vertrag.py` Vertrag PHP gegen Flask; Browser-Tests `allinkl/test/*_browser.sh`
- `allinkl/skripte/deploy-allinkl.sh --dev [--trocken]` (erlaubt); `--live --ja` nur nach Martins Ja
- `skripte/heimserver-deploy.sh` für v1/Flask auf dem Heimserver (einziger Weg nach `/opt/stacks`)

**Abhängigkeiten:** PHP 8.4 + MariaDB (Tabellen `futter_*`); AGFF-Login (client `futter`, Recht `futter.admin`), sonst
E-Mail-Code; OCR bleibt auf dem Heimserver; `mediathek.json` ist Original für Heureka; `agff-apps.js` aus der Leiste.

**Fallstricke**
- Browser-Speicher `agffV2*` und IndexedDB `agff-futter-v2` sind mit Pratum geteilt: nur eigene Daten schreiben und löschen
- Build-Nummer überall gleich erhöhen (`?v=`, `sw.js`, `ASSET_BUILD`) und im Commit-Titel nennen (z.B. `b1-103`)
- Deploy baut aus dem letzten Commit; `konfig.php` auf dem Server und `.env` nie lesen oder überschreiben
- `/opt/stacks` nie direkt anfassen; dev nie ohne gültigen Block `dev-app-sperre`
- Öffentliches Repo: keine Geheimnisse, Datenbanken, Nutzerdaten; `agff-apps.js` nie von Hand ändern
