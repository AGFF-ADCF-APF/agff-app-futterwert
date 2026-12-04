// «Ins Wiesenjournal» (Auftrag Martin 04.12.2026): zwei Knöpfe unter dem Ergebnis einer Beurteilung. Läuft in journal_browser.sh
// gegen den Prüfstand (127.0.0.1 gilt wie dev: Journal https://dev-app.graswachstum.ch/journal/). Alle Daten sind erfunden.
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
    }
    pruefe('keine Skriptfehler', fehler.length === 0, fehler);
  } finally { await browser.close(); }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler'); process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
