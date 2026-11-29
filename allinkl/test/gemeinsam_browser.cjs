// Futter und Pratum unter derselben Adresse (wie app.graswachstum.ch): Daten der anderen App überstehen Laden, Speichern,
// Löschen und Wiederherstellen. Läuft in gemeinsam_browser.sh (Puppeteer im Container) gegen den Prüfstand (allinkl/test/start.sh)
// auf http://127.0.0.1:5097 (/futter/ = PHP-Port, /pratum/ = Pratum aus ~/git/agff-app-pratum/public). Alle Daten sind erfunden.
const puppeteer = require('puppeteer');

const BASE = 'http://127.0.0.1:5097';
let ok = 0; let fail = 0;
function pruefe(name, bedingung, info) { if (bedingung) { ok++; console.log('  ok    ' + name); } else { fail++; console.log('  FEHLT ' + name + (info !== undefined ? ' ' + JSON.stringify(info).slice(0, 600) : '')); } }

const PRATUM_KEYS = ['agffV2Aufnahmen', 'agffV2Fotopunkte', 'agffV2Referenzen'];
const SECRET = 'S'.repeat(43);

async function oeffnen(page, app) {
  // Beim Verlassen schreibt eine App nur ungespeicherte eigene Änderungen (flush); fremde Änderungen dazwischen bleiben erhalten.
  await page.goto(BASE + '/' + app + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => window.__app && window.Wiese && window.Fotos, { timeout: 20000 });
  await new Promise((r) => setTimeout(r, 400));               // Start-Aufräumen (Fotos) und erstes Speichern abwarten
}
const roh = (page, keys) => page.evaluate((keys) => Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])), keys);
const fotoDa = (page, id) => page.evaluate((id) => window.Fotos.blob(id).then((b) => !!b).catch(() => false), id);
const futterDb = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('agffV2') || 'null'));
async function klickLoeschen(page, hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForSelector('[data-act="wipe"]', { timeout: 10000 });
  await page.click('[data-act="wipe"]');
  await new Promise((r) => setTimeout(r, 800));
}

/** Pratum-Daten mit Feldern, die nur Pratum kennt: 4 Kreise mit «lu», lueckenHand, Fotopunkt mit manuellem Standort, Referenzbild */
async function pratumAnlegen(page) {
  return page.evaluate(async () => {
    const bild = async (farbe) => { const c = document.createElement('canvas'); c.width = 160; c.height = 120; const g = c.getContext('2d'); g.fillStyle = farbe; g.fillRect(0, 0, 160, 120); return window.Fotos.speichern(c, 'futter', 'x'); };
    const fp = await bild('#3a7'); const ref = await bild('#a73');
    const jetzt = new Date().toISOString();
    localStorage.setItem('agffV2Aufnahmen', JSON.stringify([{ id: 'auTest01', createdAt: jetzt, updatedAt: jetzt, kopf: { ort: 'Testhof', parzelle: 'Hausmatte', datum: jetzt.slice(0, 10) },
      kreise: [{ g: 50, k: 30, kr: 20, lu: 5 }, { g: 60, k: 20, kr: 20, lu: 0 }, { g: 40, k: 40, kr: 20, lu: 10 }, { g: 55, k: 25, kr: 20, lu: 2 }], lueckenHand: true, luecken: 4, arten: [] }]));
    localStorage.setItem('agffV2Fotopunkte', JSON.stringify([{ id: 'fpTest01', name: 'Hausmatte', notiz: '', createdAt: jetzt, lat: 46.9, lon: 7.4, acc: 5, richtung: 90, manuell: true,
      fotos: [{ id: fp.id, at: jetzt, w: 160, h: 120 }] }]));
    localStorage.setItem('agffV2Referenzen', JSON.stringify([{ id: ref.id, lp: 1, st: 3, at: jetzt }]));
    return { fp: fp.id, ref: ref.id };
  });
}
/** Futter-Daten mit Freigabe- und Kurszugang und einem Foto an der Probe */
async function futterAnlegen(page) {
  return page.evaluate(async (SECRET) => {
    const c = document.createElement('canvas'); c.width = 160; c.height = 120; c.getContext('2d').fillRect(0, 0, 80, 80);
    const meta = await window.Fotos.speichern(c, 'futter', 'prTest01');
    const jetzt = new Date().toISOString();
    const db = JSON.parse(localStorage.getItem('agffV2') || '{"v":1,"anlaesse":[],"proben":[],"prefs":{}}');
    db.anlaesse = (db.anlaesse || []).filter((a) => a.id !== 'anTest01').concat([{ id: 'anTest01', titel: 'Silo-Kurs', createdAt: jetzt, updatedAt: jetzt,
      space: { id: 'spTest01', mode: 'w', secret: SECRET }, kursToken: 'kursTest01.' + SECRET }]);
    db.proben = (db.proben || []).filter((p) => p.id !== 'prTest01').concat([{ id: 'prTest01', typ: 'heu', anlassId: 'anTest01', createdAt: jetzt, updatedAt: jetzt, kopf: { bez: 'Probe 1' }, antworten: {}, rad: {},
      fotos: [{ id: meta.id, art: 'futter', w: 160, h: 120, mime: 'image/webp', createdAt: jetzt }] }]);
    localStorage.setItem('agffV2', JSON.stringify(db));
    return meta.id;
  }, SECRET);
}
function futterIntakt(db, label) {
  const a = db && (db.anlaesse || []).find((x) => x.id === 'anTest01');
  pruefe(label + ': Freigabe-Zugang (space) da', !!(a && a.space && a.space.secret === SECRET), a);
  pruefe(label + ': Kurszugang da', !!(a && a.kursToken === 'kursTest01.' + SECRET));
  pruefe(label + ': Probe mit Foto da', !!(db && (db.proben || []).some((p) => p.id === 'prTest01' && (p.fotos || []).length === 1)));
}

(async () => {
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    const ctx = await browser.createBrowserContext();
    const page = await ctx.newPage();
    page.on('pageerror', (e) => { fail++; console.log('  FEHLT Skriptfehler: ' + e.message); });
    page.on('dialog', (d) => d.accept());

    console.log('Daten beider Apps anlegen');
    await oeffnen(page, 'pratum');
    const pf = await pratumAnlegen(page);
    const futterFoto = await futterAnlegen(page);
    const pratumVorher = await roh(page, PRATUM_KEYS);

    console.log('Futter laden und speichern');
    await oeffnen(page, 'futter');
    await page.evaluate(() => { window.__app.save(); });
    await new Promise((r) => setTimeout(r, 400));
    pruefe('Pratum-Daten unverändert (byte-genau)', JSON.stringify(await roh(page, PRATUM_KEYS)) === JSON.stringify(pratumVorher));
    pruefe('Pratum-Fotos noch da', (await fotoDa(page, pf.fp)) && (await fotoDa(page, pf.ref)));
    futterIntakt(await futterDb(page), 'nach Futter');

    console.log('Pratum laden und speichern');
    await oeffnen(page, 'pratum');
    await page.evaluate(() => { window.__app.save(); });
    await new Promise((r) => setTimeout(r, 400));
    futterIntakt(await futterDb(page), 'nach Pratum');
    pruefe('Futter-Foto noch da', await fotoDa(page, futterFoto));

    console.log('Zwei Fenster: Pratum offen, Futter ändert, Pratum wird geschlossen');
    const p2 = await ctx.newPage(); p2.on('dialog', (d) => d.accept()); p2.on('pageerror', (e) => { fail++; console.log('  FEHLT Skriptfehler (Fenster 2): ' + e.message); });
    await oeffnen(p2, 'pratum');
    await oeffnen(page, 'futter');
    await page.evaluate(() => { const A = window.__app; const pr = A.neueProbe('mais', 'anTest01'); pr.kopf.bez = 'Neu im anderen Fenster'; A.touchProbe(pr); A.save(); });
    await new Promise((r) => setTimeout(r, 500));
    const imP2 = await p2.evaluate(() => window.__app.db.proben.some((p) => p.kopf && p.kopf.bez === 'Neu im anderen Fenster'));
    pruefe('Pratum-Fenster übernimmt die Änderung aus dem Futter-Fenster', imP2);
    await p2.evaluate(() => { window.__app.save(); });             // Pratum speichert selbst etwas (z. B. Einstellung)
    await new Promise((r) => setTimeout(r, 400));
    await p2.close({ runBeforeUnload: true });
    await new Promise((r) => setTimeout(r, 300));
    pruefe('nach Schliessen des Pratum-Fensters: neue Futter-Probe noch da', ((await futterDb(page)).proben || []).some((p) => p.kopf && p.kopf.bez === 'Neu im anderen Fenster'));
    futterIntakt(await futterDb(page), 'nach zwei Fenstern');

    console.log('Futter: Sicherung erstellen und wiederherstellen');
    await oeffnen(page, 'futter');
    const sicherung = await page.evaluate(() => window.__app.sicherungErstellen());
    const au = sicherung && sicherung.wiese && (sicherung.wiese.aufnahmen || [])[0];
    pruefe('Sicherung enthält die Aufnahme unverändert (4 Kreise, lueckenHand)', !!(au && au.kreise.length === 4 && au.lueckenHand === true && au.kreise[0].lu === 5), au);
    const fp = sicherung && sicherung.wiese && (sicherung.wiese.fotopunkte || [])[0];
    pruefe('Sicherung enthält den Fotopunkt mit «manuell»', !!(fp && fp.manuell === true), fp);
    // Datei-Wiederherstellung mit veränderten Wiese-Einträgen: darf Pratum nicht anfassen
    const geaendert = JSON.parse(JSON.stringify(sicherung));
    geaendert.wiese.aufnahmen = [{ id: 'auTest01', createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z', kopf: {}, kreise: [{ g: 1, k: 1, kr: 1 }], arten: [] }, { id: 'auTest02', createdAt: '2030-01-01T00:00:00.000Z', updatedAt: '2030-01-01T00:00:00.000Z', kopf: {}, kreise: [], arten: [] }];
    await page.evaluate((o) => window.__app.sicherungEinspielen(o, false, false), geaendert);
    pruefe('Datei-Wiederherstellung in Futter: Pratum-Daten unverändert', JSON.stringify(await roh(page, PRATUM_KEYS)) === JSON.stringify(pratumVorher));
    // Umzug: ergänzt fehlende, schreibt vorhandene nie um
    await page.evaluate((o) => window.__app.sicherungEinspielen(o, false, true), geaendert);
    const nachUmzug = JSON.parse((await roh(page, ['agffV2Aufnahmen'])).agffV2Aufnahmen);
    const a1 = nachUmzug.find((x) => x.id === 'auTest01');
    pruefe('Umzug: vorhandene Aufnahme unverändert (4 Kreise, lu, lueckenHand)', !!(a1 && a1.kreise.length === 4 && a1.kreise[0].lu === 5 && a1.lueckenHand === true), a1);
    pruefe('Umzug: fehlende Aufnahme ergänzt', nachUmzug.some((x) => x.id === 'auTest02'));
    const fpNach = JSON.parse((await roh(page, ['agffV2Fotopunkte'])).agffV2Fotopunkte);
    pruefe('Umzug: Fotopunkt behält «manuell»', fpNach.length === 1 && fpNach[0].manuell === true, fpNach);
    // zurück auf den Ausgangsstand der Aufnahmen
    await page.evaluate((v) => localStorage.setItem('agffV2Aufnahmen', v), pratumVorher.agffV2Aufnahmen);

    console.log('Futter: «Alles löschen»');
    await oeffnen(page, 'futter');
    await klickLoeschen(page, '#/daten');
    const dbNachFutter = await futterDb(page);
    pruefe('Futter-Daten gelöscht', !!dbNachFutter && !(dbNachFutter.anlaesse || []).length && !(dbNachFutter.proben || []).length, dbNachFutter);
    pruefe('Pratum-Daten unverändert', JSON.stringify(await roh(page, PRATUM_KEYS)) === JSON.stringify(pratumVorher));
    pruefe('Pratum-Fotos noch da', (await fotoDa(page, pf.fp)) && (await fotoDa(page, pf.ref)));
    pruefe('Futter-Foto gelöscht', !(await fotoDa(page, futterFoto)));

    console.log('Pratum: «Alles löschen»');
    const futterFoto2 = await futterAnlegen(page);
    await oeffnen(page, 'pratum');
    const futterVorher = (await roh(page, ['agffV2'])).agffV2;     // nach dem Laden in Pratum (bereinigt), vor dem Löschen
    await klickLoeschen(page, '#/daten');
    const nachPratum = await roh(page, PRATUM_KEYS);
    pruefe('Pratum-Daten gelöscht', PRATUM_KEYS.every((k) => nachPratum[k] === null || nachPratum[k] === '[]'), nachPratum);
    pruefe('Pratum-Fotos gelöscht', !(await fotoDa(page, pf.fp)) && !(await fotoDa(page, pf.ref)));
    futterIntakt(await futterDb(page), 'nach Pratum-Löschen');
    pruefe('Futter-Foto noch da', await fotoDa(page, futterFoto2));
    const futterNachher = await futterDb(page); const futterAlt = JSON.parse(futterVorher);
    pruefe('Futter-Anlass und -Probe inhaltlich gleich', JSON.stringify(futterNachher.anlaesse) === JSON.stringify(futterAlt.anlaesse) && futterNachher.proben.length === futterAlt.proben.length);
  } finally {
    await browser.close();
  }
  console.log('\n' + ok + ' ok, ' + fail + ' Fehler');
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.log('ABBRUCH: ' + e.message); process.exit(2); });
