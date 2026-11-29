// Verknüpfungen zwischen den AGFF-Apps (Vorschläge A1, A2, A4 der Prüfung vom 29.11.2026): Leiste «Weitere AGFF-Werkzeuge» in
// Futter und Pratum, Heureka-Szenarien aus Futter, «Passende Mischung suchen» aus Pratum. Läuft in verknuepfungen_browser.sh
// gegen den Prüfstand (allinkl/test/start.sh, http://127.0.0.1:5097, /futter/ und /pratum/). Alle Daten sind erfunden.
const puppeteer = require('puppeteer');

const BASE = 'http://127.0.0.1:5097';
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 500) : '')); } }
const leiste = (page) => page.evaluate(() => {
  const el = document.querySelector('agff-apps'); if (!el) return null;
  const links = el.shadowRoot ? [...el.shadowRoot.querySelectorAll('a')].map((a) => ({ href: a.href, text: a.textContent })) : [];
  return { lang: el.getAttribute('lang'), links, titel: el.shadowRoot && el.shadowRoot.querySelector('.titel') && el.shadowRoot.querySelector('.titel').textContent };
});

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const page = await (await browser.createBrowserContext()).newPage();
    const fehler = [];
    page.on('pageerror', (e) => fehler.push(e.message));
    // Pratum fragt «ich» (Cloud); im Prüfstand liegt Pratum nur statisch, ohne Server-Teil: diese 404 ist erwartet
    page.on('console', (m) => { if (m.type() === 'error' && !(/404/.test(m.text()) && /\/pratum\/ich$/.test((m.location() || {}).url || ''))) fehler.push(m.text() + ' ' + ((m.location() || {}).url || '')); });

    console.log('Futter: Leiste in der Hilfe');
    await page.goto(BASE + '/futter/#/hilfe', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app, { timeout: 20000 });
    await page.waitForFunction(() => { const el = document.querySelector('agff-apps'); return el && el.shadowRoot && el.shadowRoot.querySelectorAll('a').length; }, { timeout: 10000 });
    let l = await leiste(page);
    pruefe('Leiste zeigt Nachbarn, Pratum zuerst', l && l.links.length >= 3 && /\/pratum\//.test(l.links[0].href), l);
    pruefe('Leiste ohne die eigene App', l && !l.links.some((x) => /\/futter\/$/.test(x.href)), l);
    pruefe('Leiste mit «Alle Werkzeuge»', l && l.links.some((x) => /graswachstum\.ch\/de\/werkzeuge/.test(x.href)), l);
    pruefe('keine Fehler (CSP, Skript)', fehler.length === 0, fehler);

    console.log('Futter: Heureka-Szenarien');
    const kb = await page.evaluate(() => window.Konservierbarkeit.step({ id: 'prTest01', typ: 'gruen', antworten: { bestand: 'L', konserv: { verfahren: 'silo', items: { schnitt: 'nein', aufbereiter: 'nein', guelle: 'nein' } } } }, false));
    pruefe('Silage, Schnitthöhe «nein» → tiefgemaeht', /heureka\/\?szenario=tiefgemaeht/.test(kb));
    pruefe('Silage, Aufbereiter «nein» → ohneaufbereiter', /heureka\/\?szenario=ohneaufbereiter/.test(kb));
    pruefe('Gülle «nein» ohne eigenes Szenario', (kb.match(/szenario=/g) || []).length === 2, kb.match(/szenario=[a-z]+/g));
    const heu = await page.evaluate(() => window.Konservierbarkeit.step({ id: 'prTest02', typ: 'gruen', antworten: { bestand: 'L', konserv: { verfahren: 'belueftung', items: { lager: 'nein', schnitt: 'nein' } } } }, false));
    pruefe('Belüftung: Füllhöhe «nein» → zuhoch', /szenario=zuhoch/.test(heu));
    pruefe('Belüftung, kleereich → kleeheu', /szenario=kleeheu/.test(heu));
    pruefe('Belüftung: Schnitthöhe ohne Silage-Szenario', !/szenario=tiefgemaeht/.test(heu));
    await page.evaluate(() => window.Beratung.frageSheet('butter', {}));
    const ber = await page.evaluate(() => document.getElementById('sheet-root').innerHTML);
    pruefe('Beratung Buttersäure → tiefgemaeht', /heureka\/\?szenario=tiefgemaeht/.test(ber));
    await page.evaluate(() => { window.__app.closeSheet(); window.Beratung.frageSheet('essig', {}); });
    pruefe('Beratung Essig ohne Szenario', !/szenario=/.test(await page.evaluate(() => document.getElementById('sheet-root').innerHTML)));

    console.log('Pratum: Leiste und Sprache');
    fehler.length = 0;
    await page.goto(BASE + '/pratum/#/hilfe', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__app && window.Sprache, { timeout: 20000 });
    await page.waitForFunction(() => { const el = document.querySelector('agff-apps'); return el && el.shadowRoot && el.shadowRoot.querySelectorAll('a').length; }, { timeout: 10000 });
    l = await leiste(page);
    pruefe('Leiste: Futter zuerst, dann Mischungsberater', l && /\/futter\//.test(l.links[0].href) && /mischungsberater/.test(l.links[1].href), l && l.links.map((x) => x.href));
    pruefe('Leiste live ohne Lernherbar (noch nicht freigegeben)', l && !l.links.some((x) => /herbar/.test(x.href)), l && l.links.map((x) => x.href));
    await page.evaluate(() => window.Sprache.set('fr'));
    await new Promise((r) => setTimeout(r, 300));
    await page.waitForFunction(() => { const el = document.querySelector('agff-apps'); return el && el.shadowRoot && el.shadowRoot.querySelector('.titel'); }, { timeout: 10000 });
    l = await leiste(page);
    pruefe('Sprachwechsel: lang fr, Titel französisch, Links /fr/', l && l.lang === 'fr' && /ADCF/.test(l.titel) && l.links.some((x) => /\/fr\/werkzeuge/.test(x.href)), l);
    await page.evaluate(() => window.Sprache.set('de'));
    pruefe('keine Fehler (CSP, Skript)', fehler.length === 0, fehler);

    console.log('Pratum: Passende Mischung suchen');
    const href = await page.evaluate(async () => {
      const a = window.Aufnahme.neuAnlegen(); const L = window.Aufnahme.cloud.liste(); const x = L.find((y) => y.id === a.id);
      x.kopf.hoehe = 820; x.standort.wasser = 'nass'; x.ziel.nutzung = 'Weide'; x.standort.raigras = 'mässig';
      window.Aufnahme.cloud.setzen(L);
      location.hash = '#/aufnahmen/' + a.id; await new Promise((r) => setTimeout(r, 400));
      window.__app.render(); await new Promise((r) => setTimeout(r, 200));
      const k = [...document.querySelectorAll('a')].find((y) => /mischungsberater/.test(y.href) && /von=pratum/.test(y.href));
      return k ? k.getAttribute('href') : null;
    });
    pruefe('Link vorhanden, öffnet den Berater mit #…&von=pratum', !!href && /^https:\/\/graswachstum\.ch\/de\/werkzeuge\/mischungsberater#/.test(href), href);
    pruefe('Höhe 820, nass → feucht, Weide → weide', !!href && /hoehe=820/.test(href) && /wasser=feucht/.test(href) && /nutzung=weide/.test(href), href);
    pruefe('Raigras «mässig» wird nicht geraten', !!href && !/raigras=/.test(href), href);
    pruefe('kein Zweck geraten', !!href && !/zweck=/.test(href), href);
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler');
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
