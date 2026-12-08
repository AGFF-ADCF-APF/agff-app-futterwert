// Felder aus Pratum im gemeinsamen Speicher (Auftrag Martin 08.12.2026 über die Pratum-Sitzung, «Ja, nachziehen»): Futter zeigt sie
// nicht, lässt sie beim Speichern aber unverändert stehen – Proben antworten.futterart (Pratum 1.25.0), Wiesenaufnahmen arten[].nv,
// ziel.nv (p1-24), dazu bis 8 Kreise mit lu und lueckenHand. Alte Daten ohne diese Felder bleiben, wie sie waren.
// Läuft in felder_browser.sh gegen den Prüfstand (allinkl/test/start.sh). Alle Daten sind erfunden.
const puppeteer = require('puppeteer');

const BASE = 'http://127.0.0.1:5097/futter/';
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 400) : '')); } }
const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const bereit = (page) => page.waitForFunction(() => window.__app && window.Aufnahme && window.Model, { timeout: 20000 });
const AUFNAHME = {
  id: 'auPratum01', createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', kopf: { ort: 'Testhof', datum: '2026-12-01' },
  kreise: [{ g: 60, k: 20, kr: 20, lu: 10 }, { g: 50, k: 30, kr: 20, lu: 20 }, { g: 70, k: 10, kr: 20, lu: 5 }], luecken: 15, lueckenHand: true,
  arten: [{ n: 'Hornklee', kat: 'kl', p: 10, nv: 'fr:Lotier corniculé' }, { n: 'Knaulgras', kat: 'fg', p: 30 }],
  ziel: { foerdern: ['Englisches Raigras'], zurueck: ['Blacke'], nv: { 'Englisches Raigras': 'it:Loglio inglese', Blacke: 'de:Stumpfblättrige Blacke', Fremd: 'de:Nicht in Liste' } },
};

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await (await browser.createBrowserContext()).newPage();
    const fehler = []; page.on('pageerror', (e) => fehler.push(e.message));
    await page.goto(BASE, { waitUntil: 'load' }); await bereit(page);

    console.log('Prüfung der Felder (Model.cleanProbe, Aufnahme.clean)');
    const c = await page.evaluate((au) => {
      const M = window.Model; const A = window.__app; const p = A.neueProbe('gruen', null);
      const mit = (fa) => M.cleanProbe(Object.assign({}, p, { antworten: Object.assign({}, p.antworten, { futterart: fa }) }));
      const cl = window.Aufnahme._t.clean;
      const falsch = cl(Object.assign({}, au, { arten: [{ n: 'Hornklee', kat: 'kl', p: 10, nv: 'en:Bird' }, { n: 'Rotklee', kat: 'kl', p: 5, nv: 'x'.repeat(90) }] }));
      const alt = { id: 'auAlt0001', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z', kreise: [{ g: 1, k: 2, kr: 3 }, { g: 4, k: 5, kr: 6 }], arten: [{ n: 'Knaulgras', kat: 'fg', p: 30 }], ziel: { foerdern: ['Fromental'] } };
      const ca = cl(alt);
      return {
        silage: mit('silage').antworten.futterart, bodenheu: mit('bodenheu').antworten.futterart, ungueltig: 'futterart' in mit('mais').antworten,
        ohne: 'futterart' in M.cleanProbe(p).antworten,
        au: JSON.parse(JSON.stringify(cl(au))), falschNv: falsch.arten.map((x) => x.nv || null),
        alt: JSON.parse(JSON.stringify(ca)), altGleich: JSON.stringify(cl(ca)) === JSON.stringify(ca),
      };
    }, AUFNAHME);
    pruefe('futterart silage bleibt', c.silage === 'silage', c.silage);
    pruefe('futterart bodenheu bleibt', c.bodenheu === 'bodenheu', c.bodenheu);
    pruefe('ungültige futterart fällt weg', c.ungueltig === false);
    pruefe('Probe ohne futterart bekommt keine', c.ohne === false);
    pruefe('arten[].nv bleibt, fehlendes nv bleibt weg', c.au.arten[0].nv === 'fr:Lotier corniculé' && !('nv' in c.au.arten[1]), c.au.arten);
    pruefe('ziel.nv nur für Arten der Listen', JSON.stringify(c.au.ziel.nv) === JSON.stringify({ 'Englisches Raigras': 'it:Loglio inglese', Blacke: 'de:Stumpfblättrige Blacke' }), c.au.ziel.nv);
    pruefe('3 Kreise mit lu, lueckenHand bleiben', c.au.kreise.length === 3 && c.au.kreise[2].lu === 5 && c.au.lueckenHand === true, c.au.kreise);
    pruefe('nv mit fremder Sprache oder zu lang fällt weg', c.falschNv[0] === null && c.falschNv[1] === null, c.falschNv);
    pruefe('alte Aufnahme: 2 Kreise ohne lu, kein nv, kein lueckenHand', c.alt.kreise.length === 2 && !('lu' in c.alt.kreise[0]) && !('nv' in c.alt.ziel) && !('lueckenHand' in c.alt) && !('nv' in c.alt.arten[0]), c.alt);
    pruefe('alte Aufnahme bleibt beim erneuten Prüfen gleich', c.altGleich);

    console.log('Pratum schreibt, Futter speichert danach selbst');
    await page.evaluate((au) => {
      const A = window.__app; const p = A.neueProbe('gruen', null); p.bez = 'Futterart-Test'; A.save();
      localStorage.setItem('agffV2Aufnahmen', JSON.stringify([au]));
      window.__probeId = p.id;
    }, AUFNAHME);
    await warte(1200);
    const pid = await page.evaluate(() => window.__probeId);
    // so schreibt Pratum: futterart in die Probe im gemeinsamen «agffV2»
    await page.evaluate((id) => { const d = JSON.parse(localStorage.getItem('agffV2')); const p = d.proben.find((x) => x.id === id); p.antworten.futterart = 'heu'; p.updatedAt = new Date().toISOString(); localStorage.setItem('agffV2', JSON.stringify(d)); }, pid);
    await page.reload({ waitUntil: 'load' }); await bereit(page);
    await page.evaluate((id) => { const A = window.__app; const p = A.probeById(id); p.bez = 'In Futter geändert'; A.touchProbe(p); A.save(); }, pid);
    await warte(1200);
    const nachP = await page.evaluate((id) => JSON.parse(localStorage.getItem('agffV2')).proben.find((x) => x.id === id), pid);
    pruefe('Futter speichert die Probe: futterart heu bleibt', nachP && nachP.bez === 'In Futter geändert' && nachP.antworten.futterart === 'heu', nachP && nachP.antworten);

    // Wiesenaufnahme in Futter ändern (Punktraster in Kreis 1 übernehmen) → ganze Liste wird geschrieben
    await page.evaluate(() => window.Aufnahme.rasterUebernehmen({ id: 'auPratum01', kreis: 0 }, { gras: 0.55, kl: 0.25, luecken: 0.1, kf: 0.5, kg: 0.1 }));
    await warte(300);
    const nachA = await page.evaluate(() => JSON.parse(localStorage.getItem('agffV2Aufnahmen'))[0]);
    pruefe('Kreis 1 aus dem Raster, mit lu', nachA.kreise[0].g === 55 && nachA.kreise[0].k === 25 && nachA.kreise[0].lu === 10, nachA.kreise[0]);
    pruefe('Kreise 2 und 3 unverändert', JSON.stringify(nachA.kreise.slice(1)) === JSON.stringify(AUFNAHME.kreise.slice(1)), nachA.kreise);
    pruefe('arten[].nv und ziel.nv nach dem Speichern in Futter', nachA.arten[0].nv === 'fr:Lotier corniculé' && nachA.ziel.nv && nachA.ziel.nv.Blacke === 'de:Stumpfblättrige Blacke', { arten: nachA.arten, nv: nachA.ziel.nv });

    console.log('Aufnahme mit nur 1 Kreis (Pratum) anzeigen');
    const eins = await page.evaluate(() => {
      const L = JSON.parse(localStorage.getItem('agffV2Aufnahmen')); L.push({ id: 'auEinKreis', createdAt: '2026-12-02T00:00:00.000Z', updatedAt: '2026-12-02T00:00:00.000Z', kreise: [{ g: 70, k: 20, kr: 10, lu: 5 }] });
      localStorage.setItem('agffV2Aufnahmen', JSON.stringify(L));
      return true;
    });
    await page.reload({ waitUntil: 'load' }); await bereit(page);
    const r = await page.evaluate(() => { try { const h = window.Aufnahme.render('auEinKreis'); return { ok: true, kreise: (h.match(/<b>Kreis \d/g) || []).length }; } catch (e) { return { ok: false, e: e.message }; } });
    pruefe('Anzeige ohne Fehler, 1 Kreis', eins && r.ok && r.kreise === 1, r);
    pruefe('keine Skriptfehler', fehler.length === 0, fehler);
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler');
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
