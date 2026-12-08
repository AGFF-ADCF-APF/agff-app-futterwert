# Futter v2 auf all-inkl (PHP + MySQL)

Port der Flask-API von Futter v2 nach PHP für `app.graswachstum.ch/futter` (und `/wiese`). Plan und Begründung:
[`docs/PORTIERUNG-ALL-INKL.md`](../docs/PORTIERUNG-ALL-INKL.md). Die Browser-App (`static/v2`, `templates/v2`) bleibt
unverändert und wird beim Bauen übernommen – es gibt keine zweite Kopie.

## Aufbau

```
allinkl/
  lib/            PHP-Code (auf dem Server ausserhalb der Dokumentenwurzel)
    kern.php        Konfiguration, MySQL (PDO), JSON, Sicherheits-Header, Ratenbegrenzung (Tabelle rate_treffer), AES-GCM/HMAC
    seiten.php      Seiten, sw.js, Manifest, api/basis, api/config
    statistik.php   anonyme Beiträge, Vergleich, Schweiz-Übersicht, CSV-Export (Rundung und fsum exakt wie Python)
    rueckmeldung.php  Rückmeldung zur Beta
    sso.php         Admin-Anmeldung mit dem AGFF-Konto (Ed25519 über sodium), admin_ok()
    mail.php        Einmal-Codes, Versand über mail() (Testmodus: V2_MAIL_DRYRUN_FILE wie in Flask)
    konto.php       Konto: Anmeldung per Code/Link, Geräte, Cloud-Daten je App, Fotos, Antrag auf mehr Foto-Speicher
    spaces.php      Freigaben: Datensätze, Fotos, Links erneuern, Gruppen-Beitritt per Code
    kurs.php        Kurse: Anlegen/Aktivieren, Beitritt, Etiketten, Ersterfassung, Beurteilungen, Fotos, «Meine Kurse»
    pool.php        Probenpool der Kursleitenden, öffentliche Sammlungen, Übernahme in Kurse
    admin.php       Kursleitung (Status, Antrag, Freischaltung), Einladungscodes, Admin-Übersicht
  public/         Dokumentenwurzel-Teil: index.php (Router), .htaccess; beim Bauen kommt assets/ (= static/v2) dazu
  schema.sql      MySQL/MariaDB-Schema, alle Tabellen mit Präfix futter_ (die Datenbank darf geteilt sein, auf dev mit dem Journal)
  skripte/bauen.py   Paket bauen: lib, public+assets, vorgerenderte Seiten (Futter/Wiese), basis.json, build.txt
  skripte/deploy-allinkl.sh   Auslieferung nach all-inkl (--dev einrichten | --dev [--trocken] | --live …), Sicherung vor jedem Deploy
  skripte/server.php  läuft auf dem Server: konfig.php prüfen (nur Namen), Schema einspielen, Datenbank sichern, Umzug in eine andere Datenbank
  skripte/db-umzug.sh Umzug in die Journal-Datenbank (--live --ja); startet Martin, weil es den Zugang abfragt
  dev/            Tor der Testumgebung (tor.php + .htaccess, nur auf dev): Zugang nur mit Admin-Anmeldung über das AGFF-Konto
  test/           lokale Nachbildung von all-inkl (PHP 8.4 + MariaDB 10.11) und Prüfstand gegen Flask
```

Konfiguration: `konfig.php` neben `lib/` (nie im Repo), Vorlage `konfig.example.php`. Gleiche Namen wie in `.env`.
Nach dem Umzug in eine andere Datenbank liegt deren Zugang in `konfig-db.php` daneben (Rechte 600, ersetzt `DB_DSN`, `DB_USER`,
`DB_PASS`); `konfig.php` bleibt unverändert. Datei `wartung` neben `lib/`: die API antwortet mit 503 `WARTUNG` (setzt der Umzug selbst).

## Testen

```bash
allinkl/test/start.sh                     # baut, startet PHP (127.0.0.1:5097/futter/) und Flask-Referenz (127.0.0.1:5098/v2/)
python3 -I allinkl/test/vertrag.py        # gleiche Anfragen an beide, Antworten vergleichen
```

`start.sh` beginnt jedes Mal mit leeren Datenbanken. Der Prüfstand ersetzt Zufallswerte (IDs, Zeiten) durch Platzhalter und
vergleicht Status, Sicherheits-Header und JSON.

## Stand

| Bereich | Stand |
|---|---|
| Kern (Konfiguration, DB, Header, Ratenbegrenzung, Krypto) | portiert |
| Seiten, sw.js, Manifest, Basis, Config, Modus Wiese | portiert, geprüft |
| Statistik (Beiträge, Vergleich, Schweiz, CSV) | portiert, geprüft |
| Rückmeldung | portiert, geprüft |
| Admin-Anmeldung (SSO) | portiert, Fehlerwege geprüft; Anmeldung mit echtem Token noch offen |
| E-Mail-Codes, Freigaben (Spaces) inkl. Fotos und Gruppen-Beitritt | portiert, geprüft |
| Konto und Cloud-Speicherung, Antrag Foto-Speicher | portiert, geprüft |
| Kurse, Pool, Administration (Übersicht, Kursleitung, Einladungen) | portiert, geprüft |
| Texterkennung | läuft auf dem Home-Server (Flask, `/futter/v2/api/labor/*`, CORS über `OCR_CORS_ORIGINS`); die PHP-App nennt die Adresse unter `api/labor/config` (konfig `OCR_URL`, ergänzt die CSP). Kein Server eingestellt oder erreichbar (30 s) → «Auf meinem Gerät» |
| Deploy-Skript (dev mit Tor, live mit Bestätigung) | in Betrieb (dev und live) |
| Datenumzug Server-Daten | `allinkl/skripte/umzug.sh --lokal|--dev|--live` (Export im Flask-Container → SSH-Pipe → `skripte/umzug.php`, alter → neuer Schlüssel, Fotos mit). Lokal geprüft mit `allinkl/test/umzug_pruefen.sh` (10/10 gleich); dev nur mit Testdaten; live wartet auf Martin |
| Umzugsseite (Browserdaten, Plan Abschnitt 4) | `static/v2/umzug.js`, `api/umzug` (Flask `V2_UMZUG_ZIEL`, PHP `UMZUG_QUELLE`), Einstieg `/futter/umzug` ohne COOP-Sperre. Browser-Test `allinkl/test/umzug_browser.sh` (8/8). Eingeschaltet am 24.11.2026: live `UMZUG_QUELLE`, Home-Server `V2_UMZUG_ZIEL` (Vorgabe in `docker-compose.yml`) |
| Datenbank des Journals (06.12.2026) | Befund: live lag Futter in der Datenbank des Lernherbars (ein Benutzer mit allen Rechten für beide; `heimserver-werkzeuge/datenbanken/DB-UPGRADES-2026-12.md`, Punkt 2). Entscheid Martin: Futter zieht in die Datenbank des Journals (live d048fefe), weil Einträge künftig direkt in den Ernterapport fliessen sollen; dev liegt schon mit Journal dev in d048feff. Die Zieldatenbank darf andere Tabellen haben, nur keine `futter_*`. `skripte/db-umzug.sh`: Sicherung, API kurz 503, Tabellen `futter_*` per PDO kopieren, Zeilen und `CHECKSUM TABLE` je Tabelle vergleichen, Zugang als `konfig-db.php`. Bei einem Fehler wird die neue Datenbank wieder geleert, die alte bleibt unverändert. Rückweg: `konfig-db.php` löschen. Alte Tabellen nach der Bewährung: `server.php alt-entfernen --ja`. Lokal geprüft (MariaDB 10.11.20, 26 Tabellen mit Testdaten, Fehlerwege, 503). |
| Schnittstelle «Qualität» mit dem Wiesenjournal (08.12.2026, b1-108) | Einstieg `#/aus-journal?v=1&bez=…&datum=…&fa=gruen\|silage\|heu\|bodenheu&aufwuchs=…&stadium=…&bestand=…&ref=s-…\|p-…` (Knopf «Fertiges Futter beurteilen» im Journal): streng geprüft (ein ungültiger Wert verwirft den Link, Hinweis, Startseite), legt eine vorbelegte Probe an (fa → Typ: silage → Grassilage, heu/bodenheu → Heu), merkt `kopf.journal` (Name wie Pratum 1.26.0, b1-109; in b1-108 `kopf.journalRef`; privat, nicht in der Analyse) und `antworten.futterart`, ersetzt den Hash durch die Route der Probe; gleiche ref und gleiches Datum öffnen die bestehende Probe. «Ins Wiesenjournal» → `ernte/futterwert` gibt zusätzlich `ref`, `stadium`, `bestand`, `fa`, `bodentrocknung` (nur Heu mit Futterart) und `datum` zurück, alle freiwillig. Test: `allinkl/test/journal_browser.sh` (41). |
| Felder aus Pratum bleiben (08.12.2026, b1-107) | Im gemeinsamen Speicher lässt Futter Pratums Felder beim Speichern stehen, ohne sie anzuzeigen: Proben `antworten.futterart` ('gruen', 'silage', 'heu', 'bodenheu'; Pratum 1.25.0, `model.js`), Wiesenaufnahmen `arten[].nv` und `ziel.nv` (gemerkte Artnamen «de:Name», p1-24) sowie bis 8 Kreise mit `lu` und `lueckenHand` (vorher kürzte Futter auf 2 Kreise, `aufnahme.js`). Aufnahmen mit 1 Kreis zeigt Futter ohne Fehler. Alte Daten bleiben unverändert. Test: `allinkl/test/felder_browser.sh` (16). |
| Stand der Software (08.12.2026, b1-106) | Auf «Daten & Datenschutz» klein und grau «v 2.0.0-beta.1 #abc1234» (vorher «Version …»). Die Version steht nur in `templates/v2/index.html` (`agff-config`); den Commit gibt `deploy-allinkl.sh` als `COMMIT` an `bauen.py`, das ihn (7 Zeichen, geprüft) in die ausgelieferte Seite schreibt, nie ins Repo. Lokal und auf dem Heimserver (Flask) nur «v 2.0.0-beta.1». Test: `allinkl/test/version_browser.sh` (6; mit `COMMIT=… start.sh` und `ERWARTET=…`). |
| Ins Wiesenjournal (04.12.2026, b1-105) | Unter dem Ergebnis zwei Links: `futtermittel/neu` (Futtermittel für die Ration, `gruppe=grund`) und `ernte/futterwert` (Futterwerte eines Schnitts, zusätzlich APDN und RF). Nur Werte in der Adresse (`name`, `nel`, `rp`, `apde`, `apdn`, `rf`, `ts`, `probe`, `quelle=futterwert`), keine Betriebsdaten. TS: bei Silage aus der Auswringprobe, sonst Vorschlag (Heu 88, Silage 35, Eingrasen 16, Mais 32, GPS 35). Journal nur auf dev (`dev-app…/journal/`); auf live ausgeblendet, bis das Journal live ist. Test: `allinkl/test/journal_browser.sh` (19). |
| Traktor-Auftritt (01.12.2026, b1-104) | Beim ersten Erscheinen je Sitzung fährt der Traktor nach 1,4 s ruckelnd mit Rauch ein (`assistent.js` `auftritt()`, CSS `tk-einfahren`, `tk-rauch`); beim allerersten Besuch begrüsst er mit einer kleinen Sprechblase, nur wenn er nicht stumm ist (`begruesst` in `agffV2Assistent`). Ohne Bewegung bei «weniger Bewegung». Test: `allinkl/test/traktor_browser.sh` (12). |
| Verknüpfungen (29.11.2026, b1-103) | Leiste «Weitere AGFF-Werkzeuge» in der Hilfe (`static/v2/agff-apps.js`, erzeugt aus `heimserver-werkzeuge/apps/leiste`, nie von Hand ändern). Heureka-Szenarien nur bei klarer Zuordnung: Konservierbarkeit (Schnitthöhe, Haufen, Zinken → tiefgemaeht; Aufbereiter → ohneaufbereiter; Belüftung Füllhöhe → zuhoch; kleereiches Heu → kleeheu), Beratung (Buttersäure, Erde → tiefgemaeht; Heu schimmelt oder braun → heutau; Blätter fehlen → kleeheu; trocknet auf dem Stock zu langsam → lueftermagnicht). Test: `allinkl/test/verknuepfungen_browser.sh` (20). |
| Gemeinsamer Speicher mit Pratum (29.11.2026, b1-101) | Jede App löscht und schreibt nur ihre Daten: «Alles löschen» nur Anlässe und Proben (Fotos von Pratum bleiben), Sicherung der Wiese-Daten unverändert (roh), Wiederherstellen aus Datei ohne Wiese-Daten (die stellt Pratum her), beim Umzug nur ergänzen. Beim Verlassen schreibt die App nur Ungespeichertes; Änderungen aus einem anderen Fenster übernimmt sie (`storage`). Test: `allinkl/test/gemeinsam_browser.sh` (31 Prüfungen). Links auf v1 zeigen auf apps.graswachstum.ch/futter/ (`v1Url`). |
| «Wiese in der Cloud» aus (24.11.2026, b1-100) | Das Konto gleicht nur noch Futter ab; Wiese-Daten gleicht Pratum mit eigener Cloud ab (AGFF-Login, `agff-app-pratum/docs/cloud.md`). Einschalten von `wiese` → 409 `UMGEZOGEN`; Ausschalten und Löschen gehen weiter. Live hatte beim Abschalten 0 Konten. |
| Wiese → Pratum (24.11.2026, b1-99) | `/wiese/` leitet auf `/pratum/` weiter (`WIESE_WEITER`, Standard `/pratum/`, `'aus'` = Wiese-Modus), Links aus `agff-config` (`futterUrl`, `wieseUrl`, gesetzt in `bauen.py`). Gleicher Ursprung, Browserdaten geteilt; Pratum ab p1-16 behält Freigabe-/Kurszugänge |

Abweichungen von Flask, bewusst: Ratenbegrenzung in MySQL statt im Arbeitsspeicher; Admin-Cookie nur für den Pfad
der App (`/futter/`) statt `/`; unbekannte Adressen antworten mit JSON `{"error":"NOT_FOUND"}`; `konto/cloud` mit `app: wiese, an: true` → 409 `UMGEZOGEN` (seit b1-100); Fehler werden nie an Besucher ausgegeben (JSON 500, Stelle im Fehlerprotokoll);
E-Mail über `mail()` statt SMTP-Anmeldung (auf all-inkl liefert das Web-PHP über sendmail aus); Links in E-Mails (Kurs-Bestätigung,
Freischaltung, Antrag) zeigen auf `V2_PUBLIC_URL` bzw. die eigene Adresse statt fest auf apps.graswachstum.ch; Einladung mit ungültiger Zahl
(`max`, `tage`) → 400 statt 500; Datensätze ohne feste Reihenfolge (InnoDB: nach ID).
