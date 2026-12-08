// «Ins Wiesenjournal» (Auftrag Martin 04.12.2026): zwei Knöpfe unter dem Ergebnis einer Beurteilung. Läuft in journal_browser.sh
// gegen den Prüfstand (127.0.0.1 gilt wie dev: Journal https://dev-app.graswachstum.ch/journal/). Alle Daten sind erfunden.
// Dazu die Schnittstelle «Qualität», Fassung 1 (Auftrag Martin 08.12.2026): Einstieg #/aus-journal?… und Rückgabe von ref.
const puppeteer = require('puppeteer');
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 500) : '')); } }
(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await browser.newPage(); const fehler = []; page.on('pageerror', (e) => fehler.push(e.message));
    page.on('console', (m) => { if (m.text().startsWith('BEISPIEL ')) console.log('  ' + m.text()); });
    await page.goto('http://127.0.0.1:5097/futter/', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app, { timeout: 20000 });
    const r = await page.evaluate(async () => {
      const A = window.__app; const out = {};
      for (const [typ, antw] of [['gras', { bestand: 'AR', aufwuchs: '1', stadium: '3', sauberkeit: 'sauber', ts: '35' }], ['heu', { bestand: 'G', aufwuchs: '1', stadium: '4' }]]) {
        const p = A.neueProbe(typ, null, antw); p.kopf.bez = 'Silo Nord & Co'; A.touchProbe(p); A.save();
        await new Promise((x) => setTimeout(x, 5));   // Auswertung ist je Probe und updatedAt zwischengespeichert: neue Zeit erzwingen
        // Rad und weitere Fragen vollständig machen, falls nötig: fehlende Faktoren mit der ersten Option belegen
        const typD = window.K3.TYPEN[typ];
        typD.rad.forEach((f) => { if (!p.rad[f.id]) p.rad[f.id] = f.optionen[0].id; });
        A.touchProbe(p);
        location.hash = '#/p/' + p.id + '/ergebnis'; await new Promise((x) => setTimeout(x, 400)); A.render(); await new Promise((x) => setTimeout(x, 200));
        const links = [...document.querySelectorAll('a[data-journal]')].map((a) => a.href); if (typ === 'gras') console.log('BEISPIEL ' + links.join(' | '));
        out[typ] = { vollstaendig: A.auswertung(p).vollstaendig, fehlend: A.auswertung(p).fehlend, links, werte: A.auswertung(p).werte };
      }
      return out;
    });
    for (const typ of ['gras', 'heu']) {
      const x = r[typ];
      if (!x.vollstaendig) { pruefe(typ + ': Beurteilung vollständig (Testaufbau)', false, x.fehlend); continue; }
      pruefe(typ + ': zwei Knöpfe', x.links.length === 2, x.links);
      const [fm, er] = x.links.map((h) => new URL(h));
      pruefe(typ + ': Ziel Futtermittel', fm && fm.origin + fm.pathname === 'https://dev-app.graswachstum.ch/journal/futtermittel/neu', fm && fm.href);
      pruefe(typ + ': Ziel Ernte', er && er.origin + er.pathname === 'https://dev-app.graswachstum.ch/journal/ernte/futterwert', er && er.href);
      const q = fm.searchParams; const q2 = er.searchParams;
      const nel = Number(q.get('nel'));
      pruefe(typ + ': NEL 3–9.5, zwei Stellen', nel >= 3 && nel <= 9.5 && /^\d\.\d\d$/.test(q.get('nel')), q.get('nel'));
      pruefe(typ + ': gruppe=grund, quelle=futterwert', q.get('gruppe') === 'grund' && q.get('quelle') === 'futterwert' && q2.get('quelle') === 'futterwert');
      pruefe(typ + ': Name mit Bezeichnung, Sonderzeichen sauber kodiert', /Silo Nord & Co/.test(q.get('name')) && q.get('probe') === 'Silo Nord & Co', [q.get('name'), q.get('probe')]);
      pruefe(typ + ': TS ' + (typ === 'heu' ? '88 (Vorschlag)' : '35 (Auswringprobe)'), q.get('ts') === (typ === 'heu' ? '88' : '35'), q.get('ts'));
      pruefe(typ + ': Ernte mit APDN und RF, Futtermittel ohne', q2.has('apdn') && q2.has('rf') && !q.has('apdn') && !q.has('rf'), [q2.toString(), q.toString()]);
      pruefe(typ + ': keine Betriebsdaten (PLZ, Herkunft, Beurteiler)', !/plz|herkunft|beurteil/i.test(fm.search + er.search));
      pruefe(typ + ': Ernte mit Stadium und Bestand, ohne ref und Datum', q2.get('stadium') === (typ === 'heu' ? '4' : '3') && q2.get('bestand') === (typ === 'heu' ? 'G' : 'AR') && !q2.has('ref') && !q2.has('datum'), q2.toString());
      pruefe(typ + ': fa ' + (typ === 'heu' ? 'fehlt bei Heu ohne Angabe' : 'silage'), typ === 'heu' ? !q2.has('fa') && !q2.has('bodentrocknung') : q2.get('fa') === 'silage' && !q2.has('bodentrocknung'), q2.toString());
      pruefe(typ + ': Futtermittel ohne Angaben der Schnittstelle', !['ref', 'stadium', 'bestand', 'fa', 'datum', 'bodentrocknung'].some((k) => q.has(k)), q.toString());
    }

    console.log('Einstieg aus dem Wiesenjournal (#/aus-journal)');
    const oeffne = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await new Promise((x) => setTimeout(x, 300)); return page.evaluate(() => location.hash); };
    const zahl = () => page.evaluate(() => window.__app.db.proben.length);
    const vorher = await zahl();
    const H = '#/aus-journal?v=1&bez=Hostet+%26+Matte&datum=2026-06-12&fa=bodenheu&aufwuchs=1&stadium=4&bestand=AR&ref=s-schnitt_42&neu=egal';
    const h1 = await oeffne(H);
    const p1 = await page.evaluate(() => { const id = location.hash.split('/')[2]; return JSON.parse(JSON.stringify(window.__app.probeById(id) || null)); });
    pruefe('Hash durch die Route der Probe ersetzt', /^#\/p\/[A-Za-z0-9_-]+$/.test(h1), h1);
    pruefe('neue Probe: Heu, Bezeichnung, Datum, ref', p1 && p1.typ === 'heu' && p1.kopf.bez === 'Hostet & Matte' && p1.kopf.schnitt === '2026-06-12' && p1.kopf.journalRef === 's-schnitt_42', p1 && p1.kopf);
    pruefe('vorbelegt: Aufwuchs, Stadium, Bestand, Futterart', p1 && p1.antworten.aufwuchs === '1' && p1.antworten.stadium === '4' && p1.antworten.bestand === 'AR' && p1.antworten.futterart === 'bodenheu', p1 && p1.antworten);
    pruefe('genau eine Probe mehr', (await zahl()) === vorher + 1);
    await page.reload({ waitUntil: 'load' }); await page.waitForFunction(() => window.__app, { timeout: 20000 });
    pruefe('Neuladen: kein Doppel', (await zahl()) === vorher + 1);
    const h2 = await oeffne(H);
    pruefe('gleiche ref und Datum: bestehende Probe öffnen', h2 === h1 && (await zahl()) === vorher + 1, [h1, h2]);
    const h3 = await oeffne(H.replace('2026-06-12', '2026-08-01'));
    pruefe('gleiche ref, anderes Datum: neue Probe', h3 !== h1 && /^#\/p\//.test(h3) && (await zahl()) === vorher + 2, h3);
    const typen = [];
    for (const fa of ['gruen', 'silage', 'heu']) { const h = await oeffne('#/aus-journal?v=1&bez=Typ+' + fa + '&fa=' + fa); typen.push(await page.evaluate((id) => (window.__app.probeById(id) || {}).typ, h.split('/')[2])); }
    pruefe('fa gruen → gruen, silage → gras, heu → heu', JSON.stringify(typen) === '["gruen","gras","heu"]', typen);
    const n = await zahl(); const fehlerVorher = fehler.length;
    const falsch = ['v=2&bez=X&fa=heu', 'v=1&fa=heu', 'v=1&bez=' + 'x'.repeat(61) + '&fa=heu', 'v=1&bez=X&fa=mais', 'v=1&bez=X&fa=heu&datum=2026-02-30',
      'v=1&bez=X&fa=heu&aufwuchs=2', 'v=1&bez=X&fa=heu&stadium=8', 'v=1&bez=X&fa=heu&bestand=XX', 'v=1&bez=X&fa=heu&ref=x-1', 'v=1&bez=X&fa=heu&ref=s-' + 'a'.repeat(65), 'v=1&bez=X&fa=heu&ref=s-a%2Fb', 'v=1&bez=X&fa=__proto__'];
    const ziele = []; for (const f of falsch) ziele.push(await oeffne('#/aus-journal?' + f));
    pruefe('ungültige Links: keine Probe, Startseite', (await zahl()) === n && ziele.every((h) => h === '#/'), ziele);
    pruefe('ungültiger Link: Hinweis', await page.evaluate(() => /ungültig/.test(document.body.textContent)));
    pruefe('ungültige Links ohne Skriptfehler', fehler.length === fehlerVorher, fehler);

    console.log('Rückgabe an das Journal (ernte/futterwert)');
    const zur = await page.evaluate(async (id) => {
      const A = window.__app; const p = A.probeById(id);
      window.K3.TYPEN.heu.rad.forEach((f) => { if (!p.rad[f.id]) p.rad[f.id] = f.optionen[0].id; });
      await new Promise((x) => setTimeout(x, 5)); A.touchProbe(p);
      location.hash = '#/p/' + p.id + '/ergebnis'; await new Promise((x) => setTimeout(x, 400)); A.render(); await new Promise((x) => setTimeout(x, 200));
      return [...document.querySelectorAll('a[data-journal]')].map((a) => a.href);
    }, h1.split('/')[2]);
    const e = zur[1] ? new URL(zur[1]).searchParams : new URLSearchParams();
    console.log('  BEISPIEL ' + (zur[1] || '–'));
    pruefe('ref unverändert zurück', e.get('ref') === 's-schnitt_42', e.toString());
    pruefe('stadium, bestand, fa, datum', e.get('stadium') === '4' && e.get('bestand') === 'AR' && e.get('fa') === 'bodenheu' && e.get('datum') === '2026-06-12', e.toString());
    pruefe('bodentrocknung=1 bei Bodenheu, quelle=futterwert', e.get('bodentrocknung') === '1' && e.get('quelle') === 'futterwert', e.toString());
    const fmz = zur[0] ? new URL(zur[0]).searchParams : new URLSearchParams();
    pruefe('Futtermittel ohne ref', zur.length === 2 && !fmz.has('ref'), fmz.toString());
    const split = await page.evaluate((id) => window.Model.split(window.__app.probeById(id), 'probe'), h1.split('/')[2]);
    pruefe('ref gehört zum privaten Teil (nicht in die Analyse)', split.privat.kopf && split.privat.kopf.journalRef === 's-schnitt_42' && !(split.analyse.kopf || {}).journalRef, split.analyse.kopf);
    pruefe('keine Skriptfehler', fehler.length === 0, fehler);
  } finally { await browser.close(); }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler'); process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
