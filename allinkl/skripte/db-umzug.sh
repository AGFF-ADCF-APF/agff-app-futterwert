#!/bin/bash
# Futter v2 auf all-inkl in eine andere Datenbank umziehen (Befund 06.12.2026: live lag Futter in der Datenbank des Lernherbars;
# heimserver-werkzeuge/datenbanken/DB-UPGRADES-2026-12.md, Punkt 2). Ziel nach Martins Entscheid 06.12.2026: die Datenbank des
# Journals, weil Einträge aus Futter künftig direkt in den Ernterapport des Journals fliessen sollen (live d048fefe; dev liegt
# schon mit Journal dev in d048feff, dort ist nichts zu tun). Die Zieldatenbank darf andere Tabellen haben, nur keine futter_*.
#
# Martin startet das Skript selbst im Terminal, weil es den Zugang der Zieldatenbank abfragt (Claude gibt nie Passwörter ein).
# Vorher muss auf dem Server der Code mit «server.php umziehen» laufen (Deploy).
#
#   allinkl/skripte/db-umzug.sh --dev            dev (ohne Einzelfrage erlaubt)
#   allinkl/skripte/db-umzug.sh --live --ja      live, nur nach Martins ausdrücklichem Ja
#
# Ablauf: Sicherung der Tabellen futter_* nach apps/futter[-dev]-sicherungen/<zeit>-db-umzug/, dann auf dem Server
# «server.php umziehen»: API kurz auf 503 (Datei wartung), Tabellen kopieren, Zeilen und CHECKSUM TABLE je Tabelle vergleichen,
# Zugang als konfig-db.php (Rechte 600) neben konfig.php ablegen. konfig.php bleibt unverändert, die alte Datenbank auch.
# Rückweg: konfig-db.php auf dem Server löschen. Alte Tabellen nach der Bewährung: «php84 skripte/server.php alt-entfernen --ja».
# Der Zugang geht nur über die SSH-Verbindung (STDIN) an den Server, nie in eine Befehlszeile, ein Protokoll oder eine Datei hier.
set -euo pipefail
ZIEL=ssh-w01573d0@w01573d0.kasserver.com
W=/www/htdocs/w01573d0
PHP=php84

case "${1:-}" in
  --dev) UMGEBUNG=dev; HOST=dev-app.graswachstum.ch; APP=$W/apps/futter-dev; shift ;;
  --live) UMGEBUNG=live; HOST=app.graswachstum.ch; APP=$W/apps/futter; shift ;;
  *) echo "Aufruf: $0 --dev|--live --ja"; exit 1 ;;
esac
JA=
[ "${1:-}" = --ja ] && JA=1
if [ "$UMGEBUNG" = live ] && [ -z "$JA" ]; then
  echo "Abgebrochen: Live nur nach Martins ausdrücklichem Ja, dann mit --ja aufrufen."; exit 1
fi
STEMPEL=$(date +%Y%m%d-%H%M%S)
SICHERUNG=$APP-sicherungen/$STEMPEL-db-umzug

exec 9>"${TMPDIR:-/tmp}/futter-allinkl-$UMGEBUNG-deploy.lock"
flock -w 600 9

ssh "$ZIEL" "cd $APP && grep -q \"'umziehen'\" skripte/server.php" \
  || { echo "Auf dem Server fehlt «server.php umziehen»: zuerst deploy-allinkl.sh --$UMGEBUNG."; exit 1; }
if ssh "$ZIEL" "test -e $APP/konfig-db.php"; then
  echo "$UMGEBUNG hat schon eine eigene Datenbank (konfig-db.php vorhanden). Nichts zu tun."; exit 0
fi
ssh "$ZIEL" "cd $APP && $PHP skripte/server.php pruefen" >/dev/null || { echo "konfig.php oder Datenbank auf $UMGEBUNG nicht in Ordnung."; exit 1; }

echo "Futter $UMGEBUNG ($HOST): Zugang der Zieldatenbank (Journal; live d048fefe). Sie darf keine Tabellen futter_* haben."
read -r -p "Name der Datenbank: " DBNAME
read -r -p "Benutzer [$DBNAME]: " DBUSER
DBUSER=${DBUSER:-$DBNAME}
read -r -s -p "Passwort (wird nicht angezeigt): " DBPASS; echo
[ -n "$DBNAME" ] && [ -n "$DBPASS" ] || { echo "Abgebrochen: Name oder Passwort leer."; exit 1; }

echo "Sicherung der bisherigen Tabellen ..."
ssh "$ZIEL" "set -euo pipefail; mkdir -p -m 700 $SICHERUNG; cd $APP; $PHP skripte/server.php sichern $SICHERUNG/datenbank.sql.gz; chmod -R go-rwx $SICHERUNG"
echo "Sicherung: $SICHERUNG"

echo "Umzug (API während weniger Sekunden 503) ..."
printf '%s\n%s\n%s' "$DBNAME" "$DBUSER" "$DBPASS" \
  | python3 -I -c 'import sys, json; a = sys.stdin.read().split("\n", 2); sys.stdout.write(json.dumps({"db": a[0], "user": a[1], "pass": a[2]}))' \
  | ssh "$ZIEL" "cd $APP && $PHP skripte/server.php umziehen"
unset DBPASS

ssh "$ZIEL" "cd $APP && $PHP skripte/server.php pruefen"
ssh "$ZIEL" "cd $APP && $PHP skripte/server.php schema" >/dev/null
code=$(curl -s -o /dev/null -w '%{http_code}' -m 20 "https://$HOST/futter/api/config" || true)
echo "https://$HOST/futter/api/config -> $code (dev: Tor, ohne Anmeldung 401/302 erwartet; live: 200)"
echo "Fertig. Rückweg: ssh $ZIEL rm $APP/konfig-db.php"
