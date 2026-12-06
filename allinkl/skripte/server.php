<?php
/**
 * Hilfen für das Deploy-Skript, laufen auf dem Server (CLI) im Code-Ordner der App:
 *
 *   php84 skripte/server.php pruefen          konfig.php vollständig? (gibt nur Namen fehlender Einträge aus, nie Werte)
 *   php84 skripte/server.php schema           schema.sql einspielen (CREATE TABLE IF NOT EXISTS, wiederholbar)
 *   php84 skripte/server.php sichern <datei>  eigene Tabellen (aus schema.sql) mit mysqldump nach <datei> (gzip) sichern
 *   php84 skripte/server.php umziehen         alle Tabellen futter_* in eine andere Datenbank (ohne futter_*) kopieren und deren Zugang
 *                                             als konfig-db.php ablegen (konfig.php bleibt unverändert). Zugang als JSON auf STDIN
 *                                             {"db","user","pass"} (nur von skripte/db-umzug.sh). Während des Umzugs: API 503.
 *   php84 skripte/server.php alt-entfernen [--ja]
 *                                             nach dem Umzug: Tabellen futter_* in der alten Datenbank (Zugang aus konfig.php)
 *                                             löschen; ohne --ja nur anzeigen
 *
 * Zugangsdaten bleiben auf dem Server: Fehlermeldungen geben nur Art und SQLSTATE aus, der Zugang für mysqldump liegt nur
 * während der Sicherung in einer Datei mit Rechten 600 und wird danach gelöscht.
 */
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}
$app = dirname(__DIR__);
require $app . '/lib/kern.php';

function abbruch(string $text, int $code = 1): void
{
    fwrite(STDERR, $text . "\n");
    exit($code);
}

function db_fehler(Throwable $e): string
{
    $state = $e instanceof PDOException ? (string) ($e->errorInfo[0] ?? $e->getCode()) : '';
    return get_class($e) . ($state !== '' ? ' SQLSTATE ' . $state : '');
}

function verbinden(string $dsn, string $user, string $pass): PDO
{
    $pdo = new PDO($dsn, $user, $pass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_STRINGIFY_FETCHES => false,
    ]);
    $pdo->exec("SET NAMES utf8mb4 COLLATE utf8mb4_bin, time_zone = '+00:00'");
    return $pdo;
}

/** @return string[] Tabellen futter_* der Datenbank */
function futter_tabellen(PDO $pdo): array
{
    return $pdo->query("SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name LIKE 'futter\\_%' ORDER BY table_name")
        ->fetchAll(PDO::FETCH_COLUMN);
}

/** @return array<string, array{0:int,1:string}> je Tabelle [Zeilen, Prüfsumme] */
function stand(PDO $pdo, array $tabellen): array
{
    $s = [];
    foreach ($tabellen as $t) {
        $n = (int) $pdo->query("SELECT COUNT(*) FROM `$t`")->fetchColumn();
        $c = (string) ($pdo->query("CHECKSUM TABLE `$t`")->fetch(PDO::FETCH_NUM)[1] ?? '');
        $s[$t] = [$n, $c];
    }
    return $s;
}

/**
 * Tabellen futter_* aus der Datenbank in konfig.php in eine andere Datenbank kopieren (andere Tabellen dort bleiben unberührt,
 * futter_* darf es dort noch nicht geben), prüfen (Zeilen und
 * CHECKSUM TABLE je Tabelle) und den Zugang als konfig-db.php neben konfig.php ablegen (konfig.php bleibt unverändert).
 * Die alte Datenbank bleibt unverändert; Rückweg: konfig-db.php löschen.
 */
function db_umziehen(string $app): void
{
    $db_datei = dirname(getenv('FUTTER_KONFIG') ?: $app . '/konfig.php') . '/konfig-db.php';
    if (is_file($db_datei)) {
        abbruch('konfig-db.php ist schon da: Futter hat bereits eine eigene Datenbank');
    }
    $ein = json_decode((string) stream_get_contents(STDIN), true);
    foreach (['db', 'user', 'pass'] as $k) {
        if (!is_array($ein) || !is_string($ein[$k] ?? null) || $ein[$k] === '') {
            abbruch("Zugang der neuen Datenbank unvollständig (fehlt: $k)");
        }
    }
    if (!preg_match('/^[A-Za-z0-9_]{1,64}$/D', $ein['db'])) {
        abbruch('Name der neuen Datenbank ungültig');
    }
    $dsn_alt = (string) konfig('DB_DSN', '');
    if (!preg_match('/(?:^|;)dbname=([^;]+)/', $dsn_alt)) {
        abbruch('DB_DSN ohne dbname');
    }
    $dsn_neu = (string) preg_replace('/((?:^|;)dbname=)[^;]+/', '${1}' . $ein['db'], $dsn_alt);
    $alt = db();
    $neu = verbinden($dsn_neu, $ein['user'], $ein['pass']);
    $db_alt = (string) $alt->query('SELECT DATABASE()')->fetchColumn();
    if ($db_alt === (string) $neu->query('SELECT DATABASE()')->fetchColumn()) {
        abbruch('Die neue Datenbank ist dieselbe wie die bisherige');
    }
    if (futter_tabellen($neu)) {
        abbruch('Die neue Datenbank hat schon Tabellen futter_*: Abbruch, nichts geändert');
    }
    $tabellen = futter_tabellen($alt);
    if (!$tabellen) {
        abbruch('Die bisherige Datenbank hat keine Tabellen futter_*');
    }

    $wartung = $app . '/wartung';
    $umgestellt = false;
    touch($wartung);
    try {
        sleep(3); // laufende Anfragen fertig werden lassen
        $neu->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($tabellen as $t) {
            $neu->exec((string) $alt->query("SHOW CREATE TABLE `$t`")->fetch(PDO::FETCH_NUM)[1]);
            $spalten = $alt->query("SELECT * FROM `$t` LIMIT 0");
            $namen = [];
            for ($i = 0; $i < $spalten->columnCount(); $i++) {
                $namen[] = '`' . $spalten->getColumnMeta($i)['name'] . '`';
            }
            $ins = $neu->prepare("INSERT INTO `$t` (" . implode(', ', $namen) . ') VALUES (' . implode(', ', array_fill(0, count($namen), '?')) . ')');
            $neu->beginTransaction();
            foreach ($alt->query("SELECT * FROM `$t`", PDO::FETCH_NUM) as $zeile) {
                $ins->execute($zeile);
            }
            $neu->commit();
        }
        $neu->exec('SET FOREIGN_KEY_CHECKS = 1');
        $s_alt = stand($alt, $tabellen);
        $s_neu = stand($neu, $tabellen);
        foreach ($tabellen as $t) {
            if ($s_alt[$t] !== $s_neu[$t]) {
                throw new RuntimeException("Tabelle $t: Kopie weicht ab ({$s_alt[$t][0]} → {$s_neu[$t][0]} Zeilen)");
            }
        }

        if (is_file($db_datei)) {
            throw new RuntimeException('konfig-db.php ist schon da');
        }
        $tmp = $db_datei . '.neu';
        $alt_umask = umask(0077);
        file_put_contents($tmp, "<?php\n// Eigene Datenbank von Futter seit " . gmdate('Y-m-d H:i') . " UTC (server.php umziehen). Löschen = zurück zur Datenbank in konfig.php.\nreturn "
            . var_export(['DB_DSN' => $dsn_neu, 'DB_USER' => $ein['user'], 'DB_PASS' => $ein['pass']], true) . ";\n");
        umask($alt_umask);
        chmod($tmp, 0600);
        $k = require $tmp;
        if (!is_array($k) || ($k['DB_DSN'] ?? '') !== $dsn_neu || ($k['DB_USER'] ?? '') !== $ein['user'] || ($k['DB_PASS'] ?? '') !== $ein['pass']) {
            @unlink($tmp);
            throw new RuntimeException('konfig-db.php nicht lesbar');
        }
        rename($tmp, $db_datei);
        $umgestellt = true;
        $probe = verbinden((string) $k['DB_DSN'], (string) $k['DB_USER'], (string) $k['DB_PASS']);
        if (count(futter_tabellen($probe)) !== count($tabellen)) {
            throw new RuntimeException('Nach dem Umstellen fehlen Tabellen');
        }
        $zeilen = array_sum(array_map(fn ($x) => $x[0], $s_neu));
        echo 'Umgezogen: ' . count($tabellen) . " Tabellen, $zeilen Zeilen, Prüfsummen gleich. Futter nutzt jetzt konfig-db.php (neue Datenbank).\n";
        echo "Rückweg: konfig-db.php löschen. Alte Tabellen später mit «server.php alt-entfernen --ja» löschen.\n";
    } catch (Throwable $e) {
        if ($umgestellt) {
            @unlink($db_datei);
            fwrite(STDERR, "konfig-db.php entfernt: Futter nutzt wieder die bisherige Datenbank.\n");
        }
        // halbe Kopie in der neuen Datenbank entfernen, damit ein zweiter Versuch mit leerer Datenbank beginnt
        try {
            if ($neu->inTransaction()) {
                $neu->rollBack();
            }
            $neu->exec('SET FOREIGN_KEY_CHECKS = 0');
            foreach (futter_tabellen($neu) as $t) {
                $neu->exec("DROP TABLE `$t`");
            }
            fwrite(STDERR, "Neue Datenbank wieder geleert. Die bisherige ist unverändert.\n");
        } catch (Throwable $e2) {
            fwrite(STDERR, 'Neue Datenbank konnte nicht geleert werden (' . db_fehler($e2) . ")\n");
        }
        throw $e;
    } finally {
        @unlink($wartung);
    }
}

/** Nach dem Umzug: Tabellen futter_* in der alten Datenbank löschen (Zugang aus konfig.php, die neue steht in konfig-db.php). */
function alt_entfernen(string $app, bool $ja): void
{
    $datei = getenv('FUTTER_KONFIG') ?: $app . '/konfig.php';
    if (!is_file(dirname($datei) . '/konfig-db.php')) {
        abbruch('keine konfig-db.php: Futter nutzt noch die Datenbank aus konfig.php, nichts gelöscht');
    }
    $k = require $datei;
    $alt = verbinden((string) $k['DB_DSN'], (string) $k['DB_USER'], (string) $k['DB_PASS']);
    if ((string) $alt->query('SELECT DATABASE()')->fetchColumn() === (string) db()->query('SELECT DATABASE()')->fetchColumn()) {
        abbruch('konfig.php und konfig-db.php zeigen auf dieselbe Datenbank: nichts gelöscht');
    }
    $tabellen = futter_tabellen($alt);
    echo count($tabellen) . " Tabellen futter_* in der alten Datenbank\n";
    if (!$ja || !$tabellen) {
        echo $ja ? "nichts zu löschen\n" : "nur angezeigt; löschen mit --ja\n";
        return;
    }
    $alt->exec('SET FOREIGN_KEY_CHECKS = 0');
    foreach ($tabellen as $t) {
        $alt->exec("DROP TABLE `$t`");
    }
    echo "gelöscht\n";
}

$befehl = $argv[1] ?? '';
try {
    if ($befehl === 'pruefen') {
        $fehlt = [];
        foreach (['DB_DSN', 'DB_USER', 'DB_PASS', 'V2_SERVER_KEY'] as $k) {
            if (konfig($k) === null) {
                $fehlt[] = $k;
            }
        }
        if ($fehlt) {
            abbruch('konfig.php: leer oder fehlend: ' . implode(', ', $fehlt));
        }
        server_key(); // wirft bei falscher Länge
        $hinweise = [];
        foreach (['SMTP_FROM' => 'E-Mail-Versand (Codes)', 'SSO_PUBLIC_KEY' => 'Admin-Anmeldung mit dem AGFF-Konto', 'V2_PUBLIC_URL' => 'Links in E-Mails'] as $k => $wozu) {
            if (konfig($k) === null) {
                $hinweise[] = "$k ($wozu)";
            }
        }
        db()->query('SELECT 1');
        echo 'konfig.php ok, Datenbank erreichbar' . ($hinweise ? '; noch leer: ' . implode(', ', $hinweise) : '') . "\n";
    } elseif ($befehl === 'schema') {
        $sql = (string) file_get_contents($app . '/schema.sql');
        $sql = (string) preg_replace('/^\s*--.*$/m', '', $sql);
        $n = 0;
        foreach (preg_split('/;\s*$/m', $sql) as $befehl_sql) {
            if (trim($befehl_sql) !== '') {
                db()->exec($befehl_sql);
                $n++;
            }
        }
        $tabellen = (int) wert('SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()');
        echo "Schema eingespielt ($n Befehle), $tabellen Tabellen\n";
    } elseif ($befehl === 'sichern') {
        $ziel = $argv[2] ?? '';
        if ($ziel === '' || !is_dir(dirname($ziel))) {
            abbruch('Aufruf: server.php sichern <datei.sql.gz>');
        }
        if (!preg_match('/(?:^|;)dbname=([^;]+)/', (string) konfig('DB_DSN', ''), $m)) {
            abbruch('DB_DSN ohne dbname');
        }
        preg_match('/(?:^|[:;])host=([^;]+)/', (string) konfig('DB_DSN', ''), $h);
        // Nur die eigenen Tabellen (die Datenbank kann mit anderen Apps geteilt sein, z. B. auf dev mit dem Journal)
        preg_match_all('/CREATE TABLE IF NOT EXISTS ([a-z_0-9]+)/', (string) file_get_contents($app . '/schema.sql'), $t);
        $da = q('SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
        $tabellen = array_values(array_intersect($t[1], $da));
        if (!$tabellen) {
            echo "Datenbank: noch keine Tabellen, nichts zu sichern\n";
            exit(0);
        }
        $zugang = tempnam(sys_get_temp_dir(), 'futter-db-');
        chmod($zugang, 0600);
        $esc = fn ($v) => '"' . addcslashes((string) $v, "\\\"") . '"';
        file_put_contents($zugang, "[client]\nuser=" . $esc(konfig('DB_USER')) . "\npassword=" . $esc(konfig('DB_PASS')) . "\nhost=" . $esc($h[1] ?? 'localhost') . "\n");
        try {
            $cmd = 'mysqldump --defaults-extra-file=' . escapeshellarg($zugang) . ' --single-transaction --skip-lock-tables --no-tablespaces '
                . escapeshellarg($m[1]) . ' ' . implode(' ', array_map('escapeshellarg', $tabellen)) . ' 2>/dev/null | gzip -c > ' . escapeshellarg($ziel) . '; exit ${PIPESTATUS[0]}';
            $rc = 0;
            $aus = [];
            exec('bash -c ' . escapeshellarg($cmd), $aus, $rc);
        } finally {
            @unlink($zugang);
        }
        if ($rc !== 0) {
            abbruch("mysqldump fehlgeschlagen (Rückgabe $rc)");
        }
        chmod($ziel, 0600);
        echo 'Datenbank gesichert (' . count($tabellen) . ' Tabellen, ' . filesize($ziel) . " Byte)\n";
    } elseif ($befehl === 'umziehen') {
        db_umziehen($app);
    } elseif ($befehl === 'alt-entfernen') {
        alt_entfernen($app, in_array('--ja', $argv, true));
    } else {
        abbruch('Aufruf: server.php pruefen|schema|sichern <datei>|umziehen|alt-entfernen [--ja]');
    }
} catch (Throwable $e) {
    abbruch('Fehler: ' . db_fehler($e));
}
