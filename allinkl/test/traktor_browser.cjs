// Auftritt des Traktor-Assistenten (Auftrag Martin 01.12.2026): verzögert einfahren mit Ruckeln und Rauch (einmal je Sitzung),
// Begrüssung beim allerersten Besuch nur, wenn er nicht stumm ist; ohne Bewegung bei «weniger Bewegung». Läuft in
// traktor_browser.sh gegen den Prüfstand (allinkl/test/start.sh). Bilder nach /aus (Kontrolle von Hand).
const puppeteer = require('puppeteer');

const BASE = 'http://127.0.0.1:5097/futter/';
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 400) : '')); } }
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const zustand = (page) => page.evaluate(() => {
  const el = document.querySelector('.assist'); if (!el) return null;
  const b = el.querySelector('.assist-bubble');
  return { hidden: el.hidden, cls: el.className, bubble: b && !b.hidden ? b.textContent.trim().slice(0, 80) : null };
});

async function probeOeffnen(page, ruhe) {
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__app && window.Assistent, { timeout: 20000 });
  await page.evaluate((ruhe) => {
    if (ruhe) window.Assistent.ruhe = true;
    const A = window.__app; const p = A.neueProbe('heu', null); A.save(); location.hash = '#/p/' + p.id + '/probe';
  }, ruhe);
}

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    console.log('Erster Besuch: verzögert einfahren, dann Begrüssung');
    let ctx = await browser.createBrowserContext(); let page = await ctx.newPage();
    const fehler = []; page.on('pageerror', (e) => fehler.push(e.message));
    await page.setViewport({ width: 420, height: 800 });
    await probeOeffnen(page, false);
    await warte(300);
    let z = await zustand(page);
    pruefe('zuerst noch nicht da (wartet)', z && /anfahrt/.test(z.cls) && !/faehrt/.test(z.cls) && !z.bubble, z);
    await warte(1600);
    z = await zustand(page);
    pruefe('fährt ein (ruckelnd, Rauch)', z && /faehrt/.test(z.cls), z);
    await page.screenshot({ path: '/aus/traktor-faehrt.png' });
    await warte(3200);
    z = await zustand(page);
    pruefe('angekommen', z && !/anfahrt|faehrt/.test(z.cls), z);
    pruefe('Begrüssung als kleine Sprechblase', z && z.bubble && /Hallo! Ich bin der Traktor/.test(z.bubble), z);
    await page.screenshot({ path: '/aus/traktor-hallo.png' });
    await page.click('.assist-teaser');
    await warte(200);
    z = await zustand(page);
    pruefe('Antippen öffnet die Hilfe zum Schritt', z && z.bubble && /Los geht/.test(z.bubble), z);

    console.log('Neu laden in derselben Sitzung: kein zweites Einfahren, keine zweite Begrüssung');
    await probeOeffnen(page, false);
    await warte(400);
    z = await zustand(page);
    pruefe('sofort da, ohne Einfahren', z && !/anfahrt|faehrt/.test(z.cls), z);
    pruefe('keine zweite Begrüssung', !(z && z.bubble && /Hallo!/.test(z.bubble)), z);
    pruefe('keine Skriptfehler', fehler.length === 0, fehler);
    await ctx.close();

    console.log('Stumm geschaltet: fährt ein, aber ohne Sprechblase');
    ctx = await browser.createBrowserContext(); page = await ctx.newPage();
    await probeOeffnen(page, true);
    await warte(5500);
    z = await zustand(page);
    pruefe('angekommen, schläft', z && /schlaeft/.test(z.cls) && !/anfahrt|faehrt/.test(z.cls), z);
    pruefe('keine Begrüssung, keine Sprechblase', z && !z.bubble, z);
    await ctx.close();

    console.log('Weniger Bewegung: kein Einfahren, Begrüssung sofort');
    ctx = await browser.createBrowserContext(); page = await ctx.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await probeOeffnen(page, false);
    await warte(400);
    z = await zustand(page);
    pruefe('ohne Einfahren', z && !/anfahrt|faehrt/.test(z.cls), z);
    pruefe('Begrüssung sofort', z && z.bubble && /Hallo!/.test(z.bubble), z);
    await ctx.close();
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler');
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
