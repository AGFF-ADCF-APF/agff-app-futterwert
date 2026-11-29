/* agff-apps.js – Leiste «Weitere AGFF-Werkzeuge» für alle AGFF-Apps (© AGFF, EUPL-1.2).
 * ERZEUGT aus heimserver-werkzeuge/apps/leiste (apps.json + agff-apps.vorlage.js) mit bauen.py – nicht von Hand ändern,
 * sonst laufen die Apps auseinander. Stand: v1-a9fd0a13c7
 *
 * Einbau:  <script src="agff-apps.js" defer></script>  und an der gewünschten Stelle
 *          <agff-apps app="heureka"></agff-apps>
 *   app        Kennung dieser App (futter, pratum, heureka, weideplaner, drywatch, herbar, journal, mischung, growth):
 *              bestimmt, welche Nachbarn zuerst stehen; die eigene App erscheint nie.
 *   lang       de|fr|it|en; ohne Angabe gilt <html lang>, sonst de.
 *   umgebung   live|dev; ohne Angabe dev, wenn der Host mit «dev-» beginnt (dev-app.graswachstum.ch), sonst live.
 *   variante   kurz = nur Namen, ohne Kurztext.
 * Keine Daten, kein Speicher, keine Anfragen: nur Links. Apps ohne Adresse für die Umgebung (z.B. noch nicht live) fehlen.
 * Farbe und Schrift erbt die Leiste von der Seite; anpassbar: --agff-apps-rand, --agff-apps-ausrichtung. */
(function () {
  'use strict';
  if (!window.customElements || customElements.get('agff-apps')) return;
  var DATEN = {"v":1,"sprachen":["de","fr","it","en"],"texte":{"titel":{"de":"Weitere AGFF-Werkzeuge","fr":"Autres outils de l’ADCF","it":"Altri strumenti dell’APF","en":"More AGFF tools"},"alle":{"de":"Alle Werkzeuge","fr":"Tous les outils","it":"Tutti gli strumenti","en":"All tools"}},"alle":{"live":"https://graswachstum.ch/{sprache}/werkzeuge","dev":"https://dev-graswachstum.graswachstum.ch/{sprache}/werkzeuge"},"apps":{"futter":{"name":{"de":"Futterbeurteilung","fr":"Appréciation du fourrage","it":"Valutazione del foraggio","en":"Forage assessment"},"text":{"de":"Raufutter beurteilen","fr":"Apprécier les fourrages","it":"Valutare i foraggi","en":"Assess roughage"},"url":{"live":"https://app.graswachstum.ch/futter/","dev":"https://dev-app.graswachstum.ch/futter/"}},"pratum":{"name":{"de":"Pratum","fr":"Pratum","it":"Pratum","en":"Pratum"},"text":{"de":"Wiesen beurteilen","fr":"Évaluer les prairies","it":"Valutare i prati","en":"Assess meadows"},"url":{"live":"https://app.graswachstum.ch/pratum/","dev":"https://dev-app.graswachstum.ch/pratum/"}},"heureka":{"name":{"de":"Heureka","fr":"Heureka","it":"Heureka","en":"Heureka"},"text":{"de":"Lernspiel Silage und Heu","fr":"Jeu : ensilage et foin","it":"Gioco: insilato e fieno","en":"Game: silage and hay"},"url":{"live":"https://app.graswachstum.ch/heureka/","dev":"https://dev-app.graswachstum.ch/heureka/"}},"weideplaner":{"name":{"de":"Weideplaner","fr":"Planificateur de pâture","it":"Pianificatore pascolo","en":"Grazing planner"},"text":{"de":"Weide planen","fr":"Planifier la pâture","it":"Pianificare il pascolo","en":"Plan grazing"},"url":{"live":"https://app.graswachstum.ch/weideplaner/","dev":"https://app.graswachstum.ch/weideplaner/"}},"drywatch":{"name":{"de":"Heustock","fr":"Tas de foin","it":"Fienile","en":"Haystack"},"text":{"de":"Heustock überwachen","fr":"Surveiller le tas de foin","it":"Sorvegliare il fieno","en":"Monitor the haystack"},"url":{"live":"https://apps.graswachstum.ch/drywatch/","dev":"https://apps.graswachstum.ch/drywatch/"}},"mischung":{"name":{"de":"Mischungs-Berater","fr":"Conseiller mélanges","it":"Consulente miscele","en":"Mixture advisor"},"text":{"de":"Standardmischung wählen","fr":"Choisir un mélange standard","it":"Scegliere una miscela standard","en":"Choose a standard mixture"},"url":{"live":"https://graswachstum.ch/{sprache}/werkzeuge/mischungsberater","dev":"https://dev-graswachstum.graswachstum.ch/{sprache}/werkzeuge/mischungsberater"}},"growth":{"name":{"de":"Graswachstum","fr":"Croissance de l’herbe","it":"Crescita dell’erba","en":"Grass growth"},"text":{"de":"Karte und Kurven des Messnetzes","fr":"Carte et courbes du réseau de mesure","it":"Carta e curve della rete di misura","en":"Map and curves of the network"},"url":{"live":"https://graswachstum.ch/{sprache}/werkzeuge/datenexplorer","dev":"https://dev-graswachstum.graswachstum.ch/{sprache}/werkzeuge/datenexplorer"}},"herbar":{"name":{"de":"Lernherbar","fr":"Lernherbar","it":"Lernherbar","en":"Lernherbar"},"text":{"de":"Pflanzen sammeln und bestimmen","fr":"Récolter et identifier des plantes","it":"Raccogliere e identificare le piante","en":"Collect and identify plants"},"url":{"live":"","dev":"https://dev-app.graswachstum.ch/herbar/"}},"journal":{"name":{"de":"Wiesenjournal","fr":"Journal des prairies","it":"Diario dei prati","en":"Meadow journal"},"text":{"de":"Nutzung und Düngung je Parzelle","fr":"Utilisation et fumure par parcelle","it":"Utilizzo e concimazione per particella","en":"Use and fertilisation per plot"},"url":{"live":"","dev":"https://dev-app.graswachstum.ch/journal/"}}},"nachbarn":{"futter":["pratum","heureka","drywatch","journal"],"pratum":["futter","mischung","herbar","journal"],"heureka":["drywatch","futter","pratum"],"weideplaner":["growth","pratum","journal"],"drywatch":["heureka","futter"],"herbar":["pratum","heureka"],"journal":["futter","pratum","weideplaner","growth"],"mischung":["pratum","weideplaner"],"growth":["weideplaner","pratum"],"":["futter","pratum","heureka"]}};
  var CSS = ':host{display:block;font:inherit;color:inherit}' +
    'nav{margin:0;padding:0}' +
    '.titel{margin:0 0 8px;font-size:.85em;font-weight:700;letter-spacing:.02em;opacity:.75}' +
    'ul{list-style:none;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:8px;justify-content:var(--agff-apps-ausrichtung,flex-start)}' +
    'a{display:flex;flex-direction:column;justify-content:center;min-height:44px;box-sizing:border-box;padding:6px 12px;' +
    'border:1px solid var(--agff-apps-rand,rgba(128,128,128,.45));border-radius:10px;color:inherit;text-decoration:none;line-height:1.25}' +
    'a:hover{border-color:currentColor}' +
    'a:focus-visible{outline:3px solid currentColor;outline-offset:2px}' +
    'b{font-weight:700;font-size:.95em}' +
    'span{font-size:.8em;opacity:.75}' +
    '.alle a{border-style:dashed}';

  function umgebung(el) {
    var u = el.getAttribute('umgebung');
    if (u === 'dev' || u === 'live') return u;
    return /^dev-/.test(location.hostname) ? 'dev' : 'live';
  }
  function sprache(el) {
    var s = (el.getAttribute('lang') || document.documentElement.lang || 'de').slice(0, 2).toLowerCase();
    return DATEN.sprachen.indexOf(s) >= 0 ? s : 'de';
  }
  function adresse(url, umg, spr) { return ((url && url[umg]) || '').replace('{sprache}', spr); }
  function knoten(tag, text) { var k = document.createElement(tag); if (text) k.textContent = text; return k; }

  class AgffApps extends HTMLElement {
    static get observedAttributes() { return ['app', 'lang', 'umgebung', 'variante']; }
    connectedCallback() { this.zeichnen(); }
    attributeChangedCallback() { if (this.isConnected) this.zeichnen(); }
    zeichnen() {
      var wurzel = this.shadowRoot || this.attachShadow({ mode: 'open' });
      while (wurzel.firstChild) wurzel.removeChild(wurzel.firstChild);
      try {
        var blatt = new CSSStyleSheet(); blatt.replaceSync(CSS); wurzel.adoptedStyleSheets = [blatt];
      } catch (e) { wurzel.appendChild(knoten('style', CSS)); }
      var app = this.getAttribute('app') || '', umg = umgebung(this), spr = sprache(this);
      var kurz = this.getAttribute('variante') === 'kurz';
      var nav = knoten('nav'), liste = knoten('ul'), titel = DATEN.texte.titel[spr];
      nav.setAttribute('aria-label', titel);
      var kopf = knoten('p', titel); kopf.className = 'titel'; nav.appendChild(kopf);
      (DATEN.nachbarn[app] || DATEN.nachbarn['']).forEach(function (id) {
        var a = DATEN.apps[id], ziel = a && id !== app ? adresse(a.url, umg, spr) : '';
        if (!ziel) return;
        var li = knoten('li'), link = knoten('a');
        link.href = ziel;
        link.appendChild(knoten('b', a.name[spr] || a.name.de));
        if (!kurz) link.appendChild(knoten('span', a.text[spr] || a.text.de));
        li.appendChild(link); liste.appendChild(li);
      });
      var li = knoten('li'), link = knoten('a');
      li.className = 'alle'; link.href = adresse(DATEN.alle, umg, spr);
      link.appendChild(knoten('b', DATEN.texte.alle[spr] + ' →'));
      li.appendChild(link); liste.appendChild(li);
      nav.appendChild(liste); wurzel.appendChild(nav);
    }
  }
  customElements.define('agff-apps', AgffApps);
})();
