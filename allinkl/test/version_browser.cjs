// Stand der Software (Auftrag Martin 08.12.2026): unauffällig «v 2.0.0-beta.1 #abc1234» auf der Seite «Daten & Datenschutz»,
// ohne Anmeldung sichtbar. Den Commit setzt nur der Deploy ein (bauen.py, COMMIT); lokal steht nur «v 2.0.0-beta.1».
// Läuft in version_browser.sh gegen den Prüfstand (allinkl/test/start.sh); ERWARTET = der 7-stellige Commit oder leer.
const puppeteer = require('puppeteer');

const ERWARTET = process.env.ERWARTET || '';
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 300) : '')); } }
const stand = (page) => page.evaluate(() => {
  const p = [...document.querySelectorAll('p.small.muted')].find((x) => /^v /.test(x.textContent)); return p ? p.textContent : null;
});

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await (await browser.createBrowserContext()).newPage();
    const fehler = []; page.on('pageerror', (e) => fehler.push(e.message));
    console.log('PHP-Port (all-inkl), ' + (ERWARTET ? 'mit Commit ' + ERWARTET : 'ohne Commit'));
    await page.goto('http://127.0.0.1:5097/futter/#/daten', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app && document.querySelector('.wizard'), { timeout: 20000 });
    const t = await stand(page);
    const m = t && t.match(/^v (\d+\.\d+\.\d+(?:-[0-9A-Za-z.]+)?)(?: #([0-9a-f]{7}))? · /);
    pruefe('Form «v x.y.z[ #abc1234] · …»', !!m, t);
    pruefe('Version aus der Vorlage', m && m[1] === '2.0.0-beta.1', m && m[1]);
    pruefe(ERWARTET ? 'Commit des ausgelieferten Stands' : 'ohne Deploy kein Commit', m && (m[2] || '') === ERWARTET, m && m[2]);
    pruefe('kein «Version …» mehr', !(await page.evaluate(() => /Version 2\.0/.test(document.body.textContent))));
    pruefe('keine Skriptfehler', fehler.length === 0, fehler);

    console.log('Flask-Referenz (Heimserver): Commit bleibt leer');
    await page.goto('http://127.0.0.1:5098/v2/#/daten', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app && document.querySelector('.wizard'), { timeout: 20000 });
    const f = await stand(page);
    pruefe('nur «v 2.0.0-beta.1 · …»', !!f && /^v 2\.0\.0-beta\.1 · /.test(f), f);
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler');
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
