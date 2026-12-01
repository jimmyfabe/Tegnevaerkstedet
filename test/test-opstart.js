// Tester appens opstart (app.js) i Node: version.js, gem.js, tegn.js og app.js køres i en vm med et falsk document,
// et falsk vindue og evt. en falsk service worker og IndexedDB. Kun det, opstarten rører, er efterlignet.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { lavFalskIdb, domFejl } = require('./falsk-idb.js');

const ROD = path.join(__dirname, '..');
const laes = (f) => ({ f, kode: fs.readFileSync(path.join(ROD, f), 'utf8') });
const KODE = ['version.js', 'gem.js', 'tegn.js', 'app.js'].map(laes);
// «Tegn med mig» (startApp({ laer: true })): indlæses før app.js, som i index.html.
const LAER_KODE = ['lektioner.js', 'laer.js'].map(laes);

// Et falsk 2D-canvas: billeddata er nuller (intet tegnet), alt andet gør ingenting. Nok til laer.js' spand og miniaturer.
function falskCtx(canvas) {
  const billede = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const c = { canvas, getImageData: (x, y, w, h) => billede(w, h), createImageData: (w, h) => billede(w, h) };
  return new Proxy(c, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
}

function lavLyttere() {
  const l = {};
  return {
    add(type, f) { (l[type] = l[type] || []).push(f); },
    remove(type, f) { if (l[type]) l[type] = l[type].filter((x) => x !== f); },
    send(type, e) { for (const f of (l[type] || []).slice()) f(e || { type }); },
    antal(type) { return (l[type] || []).length; },
  };
}

function lavElement(tag) {
  const lyttere = lavLyttere();
  const klasser = new Set();
  const e = {
    tagName: String(tag).toUpperCase(), children: [], style: {}, dataset: {}, attrs: {}, hidden: false,
    textContent: '', title: '', className: '', innerHTML: '',
    classList: {
      add(...k) { for (const x of k) klasser.add(x); },
      remove(...k) { for (const x of k) klasser.delete(x); },
      toggle(k, tving) { const til = tving === undefined ? !klasser.has(k) : !!tving; if (til) klasser.add(k); else klasser.delete(k); return til; },
      contains: (k) => klasser.has(k),
    },
    appendChild(b) { e.children.push(b); return b; },
    replaceChildren(...b) { e.children = b; },
    contains(x) { return x === e || e.children.some((b) => b && typeof b.contains === 'function' && b.contains(x)); },
    remove() { e.fjernet = true; },
    setAttribute(k, v) { e.attrs[k] = String(v); },
    getAttribute(k) { return k in e.attrs ? e.attrs[k] : null; },
    removeAttribute(k) { delete e.attrs[k]; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }),
    getContext: () => falskCtx(e),
    toBlob(fn) { setTimeout(() => fn({}), 0); },
    fokus: 0,
    focus() { e.fokus++; },
    addEventListener: lyttere.add,
    removeEventListener: lyttere.remove,
    lyttere,
  };
  return e;
}

// Erstatter tegnemotoren med stubbe (motiv, lag, pensel), så farvelæg-skærmen kan åbnes uden SVG og canvas.
// fanget.v = penslens tilbagekald (vedSpand …), så en test kan fylde et felt.
function falskTegn(ctx, fanget) {
  Object.assign(ctx.Tegn, {
    hentMotiv: async () => ({ id: 't-rex', felter: [] }),
    lavMini: () => lavElement('div'), fyldLag: () => lavElement('svg'), stregLag: () => lavElement('svg'),
    saetStoerrelse: () => false, farvFelt() {}, feltVed: () => 'f1',
    lavPensel: (c, pv) => { fanget.v = pv; return { tegnIgen() {}, fjern() {}, afbryd() {} }; },
  });
}
const TREX = { farvelaeg: [{ id: 't-rex', tema: 'dino', niveau: 1, navn: 'T-rex', fil: 'motiver/x.svg' }], trin: [] };

// Starter appen. valg: { idb, sw, motiver, indst, tegning, laer, foer(ctx) } (idb/sw udeladt = findes ikke i browseren;
// indst = gemte indstillinger; tegning = falsk tegnemotor (falskTegn); laer = «Tegn med mig» med de rigtige lektioner
// og laer.js, uden bevægelse (prefers-reduced-motion); foer kaldes lige før app.js). Returnerer det, testene kan se på.
function startApp(valg) {
  const v = valg || {};
  const advarsel = lavElement('div');
  advarsel.hidden = true;
  const fejltekst = lavElement('p');
  fejltekst.hidden = true;
  const elementer = { app: lavElement('main'), advarsel, fejltekst };
  const docLyttere = lavLyttere();
  const vinduesLyttere = lavLyttere();
  const document = {
    visibilityState: 'visible', body: lavElement('body'),
    getElementById: (id) => elementer[id] || null,
    createElement: lavElement,
    createElementNS: (ns, tag) => lavElement(tag),
    addEventListener: docLyttere.add, removeEventListener: docLyttere.remove,
  };
  const konsol = { fejl: [], error: (...a) => konsol.fejl.push(a.map(String).join(' ')), log() {}, warn() {} };
  const ctx = {
    document, console: konsol, setTimeout, clearTimeout, DOMException,
    navigator: v.sw ? { serviceWorker: v.sw } : {},
    location: { genindlaest: 0, reload() { ctx.location.genindlaest++; } },
    scrollTo() {}, addEventListener: vinduesLyttere.add, removeEventListener: vinduesLyttere.remove,
    requestAnimationFrame: (f) => setTimeout(f, 0),
    ResizeObserver: class { observe() {} disconnect() {} },
    MOTIVER: v.motiver || { farvelaeg: [], trin: [] },
    URL: { createObjectURL: () => 'blob:falsk', revokeObjectURL() {} },
  };
  if (v.laer) ctx.matchMedia = (q) => ({ matches: /prefers-reduced-motion: reduce/.test(q) });
  const fanget = {};
  if (v.idb) ctx.indexedDB = v.idb;
  if (v.indst) {
    const lager = new Map([['tv_indstillinger_v1', JSON.stringify(v.indst)]]);
    ctx.localStorage = { getItem: (k) => (lager.has(k) ? lager.get(k) : null), setItem: (k, x) => lager.set(k, String(x)) };
  }
  ctx.self = ctx;
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const { f, kode } of v.laer ? KODE.slice(0, -1).concat(LAER_KODE, KODE.slice(-1)) : KODE) {
    if (f === 'app.js' && v.tegning) falskTegn(ctx, fanget);
    if (f === 'app.js' && v.foer) v.foer(ctx);
    vm.runInContext(kode, ctx, { filename: f });
  }
  return { ctx, elementer, document, docLyttere, vinduesLyttere, konsol, fanget };
}
// Første element (dybden først) under rod, som opfylder betingelsen.
function find(rod, betingelse) {
  for (const b of rod.children || []) {
    if (betingelse(b)) return b;
    const i = find(b, betingelse);
    if (i) return i;
  }
  return null;
}
function tryk(a, label) {
  const k = find(a.elementer.app, (e) => e.attrs['aria-label'] === label);
  if (!k) throw new Error('fandt ingen knap «' + label + '»');
  k.lyttere.send('click', { type: 'click', preventDefault() {} });
}
const vent = (ms) => new Promise((ok) => setTimeout(ok, ms || 30));
// Forside → Farvelæg → Dinosaurer → T-rex (kræver startApp({ tegning: true, motiver: TREX, indst: { tema: 'dino' } })).
async function tilTegning(a) {
  await vent(); tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(100); tryk(a, 'T-rex'); await vent(100);
  assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg', 'nåede ikke tegningen');
}
// Konfetti-lag, der stadig er på skærmen.
const konfetti = (a) => a.document.body.children.filter((e) => e.className === 'fest' && !e.fjernet).length;

let ok = 0;
async function t(navn, fn) {
  try { await fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

(async () => {
  await t('C1: kan IndexedDB ikke åbnes, vises ⚠ ved opstart', async () => {
    const a = startApp({ idb: { open() { throw domFejl('SecurityError', 'The operation is insecure.'); } } });
    await vent();
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.advarsel.title, /gemmes/);
  });

  await t('UI4: ⚠ ved opstart har kun fejlens navn i parentes, ikke browserens engelske tekst', async () => {
    const a = startApp({ idb: { open() { throw domFejl('SecurityError', 'The operation is insecure.'); } } });
    await vent();
    assert.match(a.elementer.advarsel.title, /privat browsing\. \(SecurityError\)$/);
    assert.doesNotMatch(a.elementer.fejltekst.textContent, /insecure/);
  });

  await t('M2: tabes forbindelsen to gange, viser boblen en dansk tekst med fejlens navn og ingen engelske ord', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    idb.tabForbindelse();
    idb.altidTabt = true;                     // også den nye forbindelse er død: gem() afviser med UnknownError
    tryk(a, 'Færdig');
    await vent(300);
    const { advarsel, fejltekst } = a.elementer;
    assert.strictEqual(advarsel.hidden, false, '⚠ vises ikke');
    assert.strictEqual(fejltekst.textContent, 'Tegningen blev ikke gemt. Luk appen helt, og åbn den igen. (UnknownError)');
    assert.strictEqual(advarsel.title, fejltekst.textContent);
    assert.doesNotMatch(fejltekst.textContent, /Connection|Indexed|Database|server|lost|Refresh|page|try again/i);
  });

  await t('M2: vores egne fejl (navnet Error eller intet navn) beholder deres danske tekst; fuldt lager har sin egen', async () => {
    const a = startApp({ idb: lavFalskIdb() });
    await vent();
    const vis = (fejl) => { a.vinduesLyttere.send('error', { error: fejl }); return a.elementer.fejltekst.textContent; };
    const dansk = 'Lageret svarer ikke, så tegningerne kan hverken gemmes eller hentes lige nu.';
    assert.strictEqual(vis(new Error(dansk)), dansk);
    assert.strictEqual(vis(Object.assign(new Error(dansk), { name: '' })), dansk);
    assert.strictEqual(vis({ message: dansk }), dansk);
    // Fuldt lager uden for et gem lover ikke, at en tegning mangler (R4-3).
    assert.strictEqual(vis(domFejl('QuotaExceededError', 'The quota has been exceeded.')),
      'Der er ikke mere plads på enheden, så temaet blev ikke husket. Slet nogle billeder eller apps.');
    // Uden for et gem lover en lagerfejl ikke, at en tegning mangler (M2b): kun et fejlet gem siger «ikke gemt».
    assert.strictEqual(vis(domFejl('InvalidStateError', 'The database connection is closing.')),
      'Noget gik galt. Luk appen helt, og åbn den igen. (InvalidStateError)');
  });

  // Teksten afhænger af, hvor fejlen kom fra, ikke af fejlens navn: kun et fejlet gem siger «Tegningen blev ikke gemt».
  await t('M2: en fejl uden for et gem (kodefejl, service worker, lageret) lover ikke, at en tegning mangler', async () => {
    const a = startApp({ idb: lavFalskIdb() });
    await vent();
    const vis = (fejl) => { a.vinduesLyttere.send('error', { error: fejl }); return a.elementer.fejltekst.textContent; };
    assert.strictEqual(vis(new TypeError('undefined is not an object')),
      'Noget gik galt. Luk appen helt, og åbn den igen. (TypeError)');
    assert.strictEqual(vis(domFejl('NotAllowedError', 'The operation is not allowed.')),
      'Noget gik galt. Luk appen helt, og åbn den igen. (NotAllowedError)');
    assert.strictEqual(vis(domFejl('AbortError', 'The transaction was aborted.')),
      'Noget gik galt. Luk appen helt, og åbn den igen. (AbortError)');
  });

  await t('M2b: «Bloker alle cookies»: en service worker, der afvises med SecurityError, overskriver ikke cookie-beskeden', async () => {
    const usikker = () => domFejl('SecurityError', 'The operation is insecure.');
    // IndexedDB svarer med onerror 20 ms efter open (som i browseren), eller open kaster straks.
    const svarSent = { open() { const req = {}; setTimeout(() => { req.error = usikker(); if (req.onerror) req.onerror(); }, 20); return req; } };
    const kasterStraks = { open() { throw usikker(); } };
    // Service workeren afvises straks (før IndexedDB har svaret) og 10 ms senere (efter).
    for (const [hvornaar, register, idb] of [
      ['straks', () => Promise.reject(usikker()), svarSent],
      ['efter 10 ms', () => new Promise((ok, nej) => setTimeout(() => nej(usikker()), 10)), kasterStraks],
    ]) {
      const sw = { controller: null, register, addEventListener() {} };
      const a = startApp({ sw, idb });
      if (hvornaar === 'straks') {
        // Forudsætningen (R4-5): afvisningen er behandlet, mens IndexedDB endnu ikke har svaret.
        await vent(5);
        assert.ok(a.konsol.fejl.some((f) => /insecure/.test(f)), 'service workerens afvisning er ikke behandlet');
        assert.strictEqual(a.ctx.Gem.status.kunHukommelse, false, 'IndexedDB havde allerede svaret');
      }
      await vent(100);
      const { advarsel, fejltekst } = a.elementer;
      assert.match(fejltekst.textContent, /Bloker alle cookies/, 'SW afvist ' + hvornaar + ': ' + fejltekst.textContent);
      assert.strictEqual(advarsel.title, fejltekst.textContent);
      assert.ok(a.konsol.fejl.some((f) => /insecure/.test(f)), 'SW afvist ' + hvornaar + ': fejlen står ikke i konsollen');
    }
  });

  // Cookie-beskeden siger, hvad en voksen skal gøre, før tegningerne i hukommelsen forsvinder: en senere fejl (fx et
  // motiv, der ikke kan hentes uden net) må ikke erstatte den med «Luk appen helt», heller ikke efter et gem i hukommelsen.
  await t('R4-2: cookie-beskeden overskrives ikke af en senere fejl, heller ikke efter et gem i hukommelsen', async () => {
    const a = startApp({ idb: { open() { throw domFejl('SecurityError', 'The operation is insecure.'); } },
      indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await vent();
    const fejl = (navn) => a.vinduesLyttere.send('error', { error: domFejl(navn, 'Load failed') });
    assert.match(a.elementer.fejltekst.textContent, /Bloker alle cookies/, 'cookie-beskeden vises ikke');
    fejl('NetworkError');
    assert.match(a.elementer.fejltekst.textContent, /Bloker alle cookies/, 'overskrevet af en senere fejl');
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    synlighed(a, 'hidden');                   // gemmer straks (i hukommelsen, og det lykkes)
    await vent(100);
    assert.strictEqual(a.ctx.Gem.status.kunHukommelse, true);
    fejl('TypeError');
    assert.match(a.elementer.fejltekst.textContent, /Bloker alle cookies/, 'overskrevet efter et gem i hukommelsen');
    assert.strictEqual(a.elementer.advarsel.title, a.elementer.fejltekst.textContent);
  });

  await t('M2b: kan service workeren ikke registreres, men lageret virker, siger ⚠ «Noget gik galt»', async () => {
    const sw = { controller: null, register: () => Promise.reject(domFejl('SecurityError', 'The operation is insecure.')),
      addEventListener() {} };
    const a = startApp({ sw, idb: lavFalskIdb() });
    await vent(100);
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Noget gik galt. Luk appen helt, og åbn den igen. (SecurityError)');
  });

  await t('M2b: en fejlet læsning af kladderne siger «Noget gik galt», ikke «ikke gemt»', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await vent(80);
    idb.tabForbindelse();
    idb.altidTabt = true;                     // også den nye forbindelse er død: alle() afviser med UnknownError
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(200);
    assert.strictEqual(a.document.body.dataset.skaerm, 'tegninger');
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Noget gik galt. Luk appen helt, og åbn den igen. (UnknownError)');
  });

  await t('M2b: et fejlet valg af eget tema (localStorage afviser) siger «Noget gik galt»', async () => {
    const a = startApp({ idb: lavFalskIdb(), tegning: true,
      motiver: { farvelaeg: [{ id: 't-rex', tema: 'dino', niveau: 1, navn: 'T-rex', fil: 'x' },
        { id: 'enhjorning', tema: 'enhjorning', niveau: 1, navn: 'E', fil: 'y' }], trin: [] },
      foer(ctx) {
        ctx.localStorage = { getItem: () => null, setItem() { throw domFejl('SecurityError', 'The operation is insecure.'); } };
      } });
    await vent();
    tryk(a, 'Dinosaurer');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'barnet kom ikke videre til forsiden');
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Noget gik galt. Luk appen helt, og åbn den igen. (SecurityError)');
  });

  // Fuldt lager vælges ud fra fejlens navn, men kun et fejlet gem af tegningen må sige «Tegningen blev ikke gemt».
  await t('R4-3: fuldt localStorage ved temavalget siger «ikke mere plads» uden «Tegningen blev ikke gemt»; et fuldt gem siger det', async () => {
    const fuld = () => domFejl('QuotaExceededError', 'The quota has been exceeded.');
    const a = startApp({ idb: lavFalskIdb(), tegning: true,
      motiver: { farvelaeg: [{ id: 't-rex', tema: 'dino', niveau: 1, navn: 'T-rex', fil: 'x' },
        { id: 'enhjorning', tema: 'enhjorning', niveau: 1, navn: 'E', fil: 'y' }], trin: [] },
      foer(ctx) { ctx.localStorage = { getItem: () => null, setItem() { throw fuld(); } }; } });
    await vent();
    tryk(a, 'Dinosaurer');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'barnet kom ikke videre til forsiden');
    assert.strictEqual(a.elementer.fejltekst.textContent,
      'Der er ikke mere plads på enheden, så temaet blev ikke husket. Slet nogle billeder eller apps.');
    // Et gem af tegningen, der fejler med fuldt lager, siger stadig, at tegningen ikke blev gemt.
    const idb = lavFalskIdb();
    const b = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(b);
    for (const db of idb.forbindelser) db.transaction = () => { throw fuld(); };
    b.fanget.v.vedSpand(10, 10);
    synlighed(b, 'hidden');
    await vent(100);
    assert.strictEqual(b.elementer.fejltekst.textContent,
      'Tegningen blev ikke gemt, fordi der ikke er mere plads på enheden. Slet nogle billeder eller apps, og prøv igen.');
  });

  // Hjem gemmer tegningen og læser så forsidens tegninger. Fejler begge, er det fejlede gem det vigtigste at vise.
  await t('M2b: et fejlet gem ved Hjem overskrives ikke af forsidens fejlede læsning', async () => {
    for (const hvornaar of ['Hjem straks', 'Hjem efter det automatiske gem']) {
      const idb = lavFalskIdb();
      const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
      await tilTegning(a);
      idb.tabForbindelse();
      idb.altidTabt = true;
      a.fanget.v.vedSpand(10, 10);
      if (hvornaar !== 'Hjem straks') await vent(1000);
      tryk(a, 'Hjem');
      await vent(300);
      assert.strictEqual(a.document.body.dataset.skaerm, 'forside', hvornaar + ': forsiden vises ikke');
      assert.strictEqual(a.elementer.fejltekst.textContent,
        'Tegningen blev ikke gemt. Luk appen helt, og åbn den igen. (UnknownError)', hvornaar);
      assert.ok(a.konsol.fejl.length >= 2, hvornaar + ': forsidens fejl står ikke i konsollen');
    }
  });

  await t('M2b: et fejlet gem af sig selv (efter 0,8 s) siger «Tegningen blev ikke gemt»', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    idb.tabForbindelse();
    idb.altidTabt = true;
    a.fanget.v.vedSpand(10, 10);
    await vent(1100);
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Tegningen blev ikke gemt. Luk appen helt, og åbn den igen. (UnknownError)');
  });

  // Et fejlet gem beskytter kun sin tekst, til tegningen er gemt: bagefter skal en ny fejl kunne ses (ikke kun i konsollen).
  await t('R4-1: efter et fejlet gem og et gem, der lykkes, viser ⚠ en senere fejl i stedet for «ikke gemt»', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    idb.tabForbindelse();
    idb.altidTabt = true;
    a.fanget.v.vedSpand(10, 10);
    synlighed(a, 'hidden');                   // appen skjules: gemmer straks, og gemmet fejler
    await vent(100);
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt/);
    idb.altidTabt = false;                    // lageret virker igen
    synlighed(a, 'hidden');
    await vent(100);
    assert.ok([...idb.data.values()].some((r) => r.felter && r.felter.f1), 'det andet gem lykkedes ikke');
    a.vinduesLyttere.send('error', { error: new TypeError('undefined is not an object') });
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Noget gik galt. Luk appen helt, og åbn den igen. (TypeError)');
  });

  await t('C1: uden IndexedDB i browseren vises ⚠ ved opstart', async () => {
    const a = startApp({});
    await vent();
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
  });

  await t('ui-3c M1: app.css sætter altid ⚠\'s plads af på farvelæg på telefonen på højkant og bruger ikke :has()', async () => {
    const css = fs.readFileSync(path.join(ROD, 'app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(css, /:has\(/, 'app.css bruger :has()');
    // Telefonens media query står flere steder i app.css: reglen skal stå i en af dem.
    const MQ = '@media (max-width: 760px) and (orientation: portrait)';
    const blokke = css.split('@media').map((b) => '@media' + b).filter((b) => b.startsWith(MQ));
    assert.ok(blokke.length, 'fandt ikke telefonens media query');
    assert.ok(blokke.some((b) => /body\[data-skaerm="farvelaeg"\] \.vaerktoejer \{ padding-right: 60px; \}/.test(b)),
      'body[data-skaerm="farvelaeg"] .vaerktoejer { padding-right: 60px; } står ikke i telefonens media query');
    // Pladsen må ikke afhænge af, om ⚠ vises: så flytter knapperne sig under barnets finger (e2e ui4 måler det).
    assert.doesNotMatch(css, /har-advarsel/, 'app.css afhænger stadig af, om ⚠ vises (har-advarsel)');
  });

  await t('C5: et tryk på ⚠ viser forklaringen, et nyt tryk skjuler den', async () => {
    const a = startApp({});
    await vent();
    const { advarsel, fejltekst } = a.elementer;
    assert.strictEqual(fejltekst.hidden, true);
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, false, 'forklaringen vises ikke');
    assert.match(fejltekst.textContent, /gemmes/);
    assert.strictEqual(advarsel.attrs['aria-expanded'], 'true');
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, true);
    assert.strictEqual(advarsel.attrs['aria-expanded'], 'false');
  });

  await t('UI: Escape lukker boblen og giver fokus tilbage til ⚠; med lukket boble gør Escape intet', async () => {
    const a = startApp({});
    await vent();
    const { advarsel, fejltekst } = a.elementer;
    const tast = (key) => a.docLyttere.send('keydown', { type: 'keydown', key, preventDefault() {} });
    tast('Escape');
    assert.strictEqual(advarsel.fokus, 0, 'Escape med lukket boble flyttede fokus');
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, false, 'boblen åbnede ikke');
    tast('Enter');
    assert.strictEqual(fejltekst.hidden, false, 'en anden tast end Escape lukkede boblen');
    tast('Escape');
    assert.strictEqual(fejltekst.hidden, true, 'Escape lukkede ikke boblen');
    assert.strictEqual(advarsel.attrs['aria-expanded'], 'false');
    assert.strictEqual(advarsel.fokus, 1, 'fokus kom ikke tilbage til ⚠');
  });

  await t('UI: en lang fejltekst kan rulles og fylder højst halvdelen af skærmens højde', async () => {
    const css = fs.readFileSync(path.join(ROD, 'app.css'), 'utf8');
    const blok = (css.match(/^\.fejltekst \{[^}]*\}/m) || [''])[0];
    assert.ok(blok, 'fandt ikke .fejltekst i app.css');
    assert.match(blok, /max-height: 50vh;/);
    assert.match(blok, /overflow-y: auto;/);
  });

  // Et falsk tryk eller klik på target, der husker, om appen stoppede det.
  function haendelse(type, target) {
    const e = { type, target, stoppet: false, stopPropagation() { e.stoppet = true; }, preventDefault() {} };
    return e;
  }

  await t('UI2: et tryk uden for boblen lukker den, og hverken trykket eller klikket bagefter når videre', async () => {
    const a = startApp({});
    await vent();
    const { advarsel, fejltekst, app } = a.elementer;
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, false, 'boblen åbnede ikke');
    const iBoblen = haendelse('pointerdown', fejltekst);
    a.docLyttere.send('pointerdown', iBoblen);
    a.docLyttere.send('pointerdown', haendelse('pointerdown', advarsel));
    assert.strictEqual(fejltekst.hidden, false, 'et tryk i boblen eller på ⚠ lukkede boblen');
    assert.strictEqual(iBoblen.stoppet, false, 'et tryk i boblen blev stoppet');
    const ned = haendelse('pointerdown', app);
    a.docLyttere.send('pointerdown', ned);
    assert.strictEqual(fejltekst.hidden, true, 'boblen lukkede ikke ved et tryk udenfor');
    assert.strictEqual(advarsel.attrs['aria-expanded'], 'false');
    assert.strictEqual(ned.stoppet, true, 'trykket nåede videre (kunne tegne eller fylde)');
    const klik = haendelse('click', app);
    a.docLyttere.send('click', klik);
    assert.strictEqual(klik.stoppet, true, 'klikket efter trykket nåede videre (kunne trykke en knap)');
    // Med lukket boble går næste tryk og klik igennem.
    const ned2 = haendelse('pointerdown', app);
    const klik2 = haendelse('click', app);
    a.docLyttere.send('pointerdown', ned2);
    a.docLyttere.send('click', klik2);
    assert.strictEqual(ned2.stoppet || klik2.stoppet, false, 'et tryk med lukket boble blev stoppet');
  });

  await t('UI2: boblen lukker ved skærmskift', async () => {
    const a = startApp({ indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await vent();
    const { advarsel, fejltekst } = a.elementer;
    assert.strictEqual(advarsel.hidden, false, '⚠ vises ikke (uden IndexedDB)');
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, false, 'boblen åbnede ikke');
    tryk(a, 'Farvelæg');
    assert.strictEqual(a.document.body.dataset.skaerm, 'temaer');
    assert.strictEqual(fejltekst.hidden, true, 'boblen blev stående efter skærmskiftet');
    assert.strictEqual(advarsel.attrs['aria-expanded'], 'false');
  });

  await t('C1: virker IndexedDB, vises intet ⚠', async () => {
    const a = startApp({ idb: lavFalskIdb() });
    await vent();
    assert.strictEqual(a.elementer.advarsel.hidden, true, '⚠ vises: ' + a.elementer.advarsel.title);
  });

  // En falsk service worker: register svarer med en registrering, hvis update tælles (og evt. afvises som uden net).
  function lavSw(updateFejl) {
    const lyttere = lavLyttere();
    const reg = { update() { sw.opdateringer++; return updateFejl ? Promise.reject(updateFejl) : Promise.resolve(); } };
    const sw = {
      controller: null, opdateringer: 0, registreret: null,
      register(url, opts) { sw.registreret = { url, opts }; return Promise.resolve(reg); },
      addEventListener: lyttere.add, removeEventListener: lyttere.remove, lyttere,
    };
    return sw;
  }
  function synlighed(a, tilstand) {
    a.document.visibilityState = tilstand;
    a.docLyttere.send('visibilitychange');
  }

  await t('C4: når appen kommer frem igen, spørges der efter en ny udgave (reg.update)', async () => {
    const sw = lavSw();
    const a = startApp({ idb: lavFalskIdb(), sw });
    await vent();
    assert.strictEqual(JSON.stringify(sw.registreret && sw.registreret.opts), '{"updateViaCache":"none"}');
    synlighed(a, 'hidden');
    await vent();
    assert.strictEqual(sw.opdateringer, 0, 'update, mens appen er skjult');
    synlighed(a, 'visible');
    await vent();
    assert.strictEqual(sw.opdateringer, 1, 'ingen update, da appen kom frem igen');
  });

  await t('C4: uden net (update afvises) vises intet ⚠', async () => {
    const sw = lavSw(new TypeError('Load failed'));
    const a = startApp({ idb: lavFalskIdb(), sw });
    await vent();
    synlighed(a, 'hidden');
    synlighed(a, 'visible');
    await vent();
    assert.strictEqual(a.elementer.advarsel.hidden, true, '⚠ vises: ' + a.elementer.advarsel.title);
  });

  await t('C4: en ny udgave på forsiden genindlæses (men ikke ved den første installation)', async () => {
    const sw = lavSw();
    const a = startApp({ idb: lavFalskIdb(), sw, indst: { tema: 'dino' } });
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside');
    sw.lyttere.send('controllerchange');
    await vent();
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst ved første installation');
    sw.lyttere.send('controllerchange');
    await vent();
    assert.strictEqual(a.ctx.location.genindlaest, 1);
  });

  await t('C2: hænger IndexedDB, viser «vælg tegning» stadig motiverne (og ⚠)', async () => {
    const idb = lavFalskIdb();
    idb.hæng = true;
    const a = startApp({
      idb, indst: { tema: 'dino' },
      motiver: { farvelaeg: [{ id: 't-rex', tema: 'dino', niveau: 1, navn: 'T-rex', fil: 'motiver/x.svg' }], trin: [] },
      foer: (ctx) => {
        if (ctx.Gem._TIDSGRAENSE) ctx.Gem._TIDSGRAENSE.aabnMs = 50;
        ctx.Tegn.hentMotiv = () => new Promise(() => {});   // miniaturerne er ikke en del af testen
      },
    });
    await vent();
    tryk(a, 'Farvelæg');
    await vent();
    tryk(a, 'Dinosaurer');
    await vent(300);
    assert.strictEqual(a.document.body.dataset.skaerm, 'tegninger');
    const gitter = find(a.elementer.app, (e) => e.className === 'gitter');
    assert.ok(gitter, 'intet gitter');
    assert.strictEqual(gitter.children.length, 1, '«vælg tegning» er tom');
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
  });

  await t('H1: tabes forbindelsen, og fejler genåbningen, giver ✓ ⚠ og ingen fest (intet gemmes i hukommelsen)', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    idb.lukForbindelse();
    idb.aabnFejler = true;
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Færdig');
    await vent(300);
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.strictEqual(konfetti(a), 0, 'konfetti, selvom tegningen ikke blev gemt');
    assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg', 'forlod tegningen');
    assert.strictEqual(a.ctx.Gem.status.kunHukommelse, false, 'faldt tilbage til hukommelsen');
  });

  await t('M1: Hjem med en ny udgave i vente viser forsiden straks og genindlæser først, når tegningen er i IndexedDB', async () => {
    const idb = lavFalskIdb();
    const sw = lavSw();
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    let gemtVedGenindlaesning = null;
    a.ctx.location.reload = () => {
      a.ctx.location.genindlaest++;
      gemtVedGenindlaesning = [...idb.data.values()].some((r) => r.felter && r.felter.f1);
    };
    await tilTegning(a);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedSpand(10, 10);
    idb.txHæng = true;                        // gemmet bliver ikke færdigt, før testen slipper det
    tryk(a, 'Hjem');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'Hjem viste ikke forsiden inden for 100 ms');
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst, før tegningen var gemt');
    idb.slipTx();
    await vent(100);
    assert.strictEqual(a.ctx.location.genindlaest, 1, 'ikke genindlæst, efter at tegningen blev gemt');
    assert.strictEqual(gemtVedGenindlaesning, true, 'genindlæst, før feltet var i IndexedDB');
  });

  // M1-skærmvalget: er barnet gået videre fra forsiden, når gemmet lander, genindlæses der ikke midt i legen; det sker
  // først ved næste besøg på forsiden (F1).
  await t('M1: er barnet gået videre fra forsiden, når gemmet lander, genindlæses først ved næste Hjem', async () => {
    const idb = lavFalskIdb();
    const sw = lavSw();
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedSpand(10, 10);
    idb.txHæng = true;
    tryk(a, 'Hjem');
    await vent(50);
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside');
    tryk(a, 'Farvelæg');
    await vent(50);
    idb.slipTx();
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'temaer');
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst, selvom barnet var gået videre');
    tryk(a, 'Hjem');
    await vent(100);
    assert.strictEqual(a.ctx.location.genindlaest, 1, 'ikke genindlæst ved næste Hjem');
  });

  await t('M1: hænger transaktionen, giver ✓ ⚠ efter tidsgrænsen og ingen fest', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true,
      foer: (ctx) => { ctx.Gem._TIDSGRAENSE.transaktionMs = 100; } });
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    idb.txHæng = true;
    tryk(a, 'Færdig');
    await vent(400);
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.advarsel.title, /svarer ikke/);
    assert.strictEqual(konfetti(a), 0, 'konfetti, selvom tegningen ikke blev gemt');
    assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg', 'forlod tegningen');
  });

  // Hjem gemmer tegningen; når barnet straks går til «vælg tegning» eller Mine tegninger, må skærmen ikke læse
  // tegningerne, før det gem er færdigt (ellers åbnes en ældre kladde, eller tegningen mangler).
  await t('L3: «vælg tegning» og Mine tegninger lige efter Hjem viser tegningen fra det sidste gem', async () => {
    const langsom = (ctx) => {                // hvert gem tager 150 ms
      const gem = ctx.Gem.gem;
      ctx.Gem.gem = (r) => vent(150).then(() => gem(r));
    };
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: langsom });
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Hjem'); await vent(5); tryk(a, 'Farvelæg'); await vent(5); tryk(a, 'Dinosaurer');
    await vent(300);
    tryk(a, 'T-rex');
    await vent(50);
    assert.strictEqual(a.fanget.v.vedViskTryk(10, 10), true, '«vælg tegning» åbnede tegningen uden kladdens felt');
    const b = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: langsom });
    await tilTegning(b);
    b.fanget.v.vedSpand(10, 10);
    tryk(b, 'Hjem'); await vent(5); tryk(b, 'Mine tegninger');
    await vent(300);
    assert.strictEqual(b.document.body.dataset.skaerm, 'galleri');
    const gitter = find(b.elementer.app, (e) => e.className === 'gitter');
    assert.deepStrictEqual(gitter.children.map((e) => e.attrs['aria-label']), ['T-rex'], 'Mine tegninger viste ikke tegningen');
  });

  // Hvert gem gemmer hele tegningen, så et gem, der venter i kø, kan bare få den nyeste kopi. Ellers venter ✓ på hele
  // køen (med et lager, der hænger: køens længde × tidsgrænsen).
  await t('A1: gem i kø slås sammen: ✓ venter højst på ét gem foran sig, og det samlede gem har alt med', async () => {
    const idb = lavFalskIdb();
    const kald = [];                          // antal streger i hvert gem, appen sender til lageret
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;                // et langsomt lager: hvert gem tager 100 ms
      ctx.Gem.gem = (r) => { kald.push(r.streger.length); return vent(100).then(() => gem(r)); };
    } });
    await tilTegning(a);
    for (let i = 0; i < 4; i++) {             // fire streger, og appen skjules efter hver: fire gem lige efter hinanden
      a.fanget.v.vedStreg({ vaerktoej: 'pensel', farve: '#e03131', bredde: 10, pkt: [i, i, 0.5] });
      synlighed(a, 'hidden');
      if (i === 0) await vent(10);            // det første gem er i gang, før de næste kommer
    }
    tryk(a, 'Færdig');
    await vent(300);                          // ét gem foran ✓ og ✓'s eget: ca. 200 ms (hele køen: 5 × 100 ms)
    assert.strictEqual(konfetti(a), 1, '✓ fejrede ikke inden for 300 ms: ventede på hele køen');
    assert.deepStrictEqual(kald, [1, 4], 'forventede ét gem i gang og ét samlet gem med alle fire streger');
    const gemt = [...idb.data.values()];
    assert.strictEqual(gemt.length, 1);
    assert.strictEqual(gemt[0].streger.length, 4, 'det samlede gem manglede streger');
    assert.strictEqual(gemt[0].faerdig, true, 'det samlede gem var ikke færdigt');
  });

  await t('M2: to tryk på ✓ og så Hjem: ét konfetti-lag, og barnet bliver på forsiden', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Færdig');
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(konfetti(a), 1, 'konfetti-lag efter to ✓');
    tryk(a, 'Hjem');
    await vent(1600);                          // efter festens timer på 1,4 s
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'trukket tilbage efter Hjem');
  });

  // L4: e2e-tjekkene c3 og c5 (som ikke kører i spærren før commit) i Node. Dobbelt-✓ er M2-testen ovenfor.
  await t('C3: en ny udgave og Hjem lige efter et felt (før gemmet efter 0,8 s): genindlæser først, når feltet er gemt', async () => {
    const idb = lavFalskIdb();
    const sw = lavSw();
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    let gemtVedGenindlaesning = null;
    a.ctx.location.reload = () => {
      a.ctx.location.genindlaest++;
      gemtVedGenindlaesning = [...idb.data.values()].map((r) => r.felter && r.felter.f1);
    };
    await tilTegning(a);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Hjem');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside');
    assert.strictEqual(a.ctx.location.genindlaest, 1, 'ikke genindlæst');
    assert.strictEqual(gemtVedGenindlaesning.length, 1, 'ingen tegning i IndexedDB ved genindlæsningen');
    assert.ok(gemtVedGenindlaesning[0], 'feltet var ikke gemt ved genindlæsningen');
  });

  await t('C5: ✓ ved fuldt lager: ⚠ (et tryk viser «plads»), ingen konfetti, og barnet bliver på tegningen', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    for (const db of idb.forbindelser) {      // put kaster QuotaExceededError (som e2e'ens fuldtLager)
      const transaction = db.transaction;
      db.transaction = (...x) => {
        const tx = transaction(...x);
        const store = tx.objectStore();
        tx.objectStore = () => Object.assign({}, store, {
          put() { throw domFejl('QuotaExceededError', 'The quota has been exceeded.'); },
        });
        return tx;
      };
    }
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Færdig');
    await vent(1700);                          // efter festens timer på 1,4 s
    const { advarsel, fejltekst } = a.elementer;
    assert.strictEqual(advarsel.hidden, false, '⚠ vises ikke');
    assert.strictEqual(konfetti(a), 0, 'konfetti, selvom tegningen ikke blev gemt');
    assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg', 'forlod tegningen, selvom den ikke blev gemt');
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, false, 'et tryk på ⚠ viser ikke forklaringen');
    assert.match(fejltekst.textContent, /plads/);
    advarsel.lyttere.send('click');
    assert.strictEqual(fejltekst.hidden, true, 'et nyt tryk på ⚠ skjuler ikke forklaringen');
  });

  await t('C5: Hjem lige efter ✓ trækker ikke barnet tilbage til galleriet', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedSpand(10, 10);
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(konfetti(a), 1, 'ingen fest efter ✓');
    tryk(a, 'Hjem');
    await vent(1700);
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'trukket tilbage efter Hjem');
  });

  // ---------- sec-F2: en tegning, der ikke blev gemt, prøves igen ----------
  const streg = (x) => ({ vaerktoej: 'pensel', farve: '#e03131', bredde: 10, pkt: [x, x, 0.5] });
  const gemteStreger = (idb) => [...idb.data.values()].map((r) => r.streger.map((s) => s.pkt[0]));
  // Et lager, der kan blive fuldt og frigøres igen: skrivninger kaster QuotaExceededError, så længe .fuld er sand.
  function fuldtLager(idb) {
    const lager = { fuld: false };
    idb.data.set = function (k, v) {
      if (lager.fuld) throw domFejl('QuotaExceededError', 'The quota has been exceeded.');
      return Map.prototype.set.call(this, k, v);
    };
    return lager;
  }

  await t('sec-F2: fejler gemmet ved Hjem, prøves det igen, før Mine tegninger læser, og stregen er ikke tabt', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);                         // streg 1 gemt af sig selv
    a.fanget.v.vedStreg(streg(2));
    idb.lukForbindelse();                     // iOS lukker forbindelsen, og genåbningen fejler én gang
    idb.aabnFejler = true;
    tryk(a, 'Hjem');
    await vent(100);
    assert.match(a.elementer.fejltekst.textContent, /kan ikke åbnes igen/);
    idb.aabnFejler = false;                   // lageret virker igen
    tryk(a, 'Mine tegninger');
    await vent(200);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]], 'streg 2 blev ikke gemt');
    const gitter = find(a.elementer.app, (e) => e.className === 'gitter');
    assert.deepStrictEqual(gitter.children.map((e) => e.attrs['aria-label']), ['T-rex']);
  });

  await t('sec-F2: forsiden prøver en tegning, der ikke blev gemt, igen, før den tæller tegningerne', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');                          // gemmet fejler, efter at forsiden har talt
    await vent(100);
    lager.fuld = false;
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Hjem'); await vent(100);
    assert.deepStrictEqual(gemteStreger(idb), [[1]], 'tegningen blev ikke gemt');
    assert.strictEqual(find(a.elementer.app, (e) => e.className === 'antal').textContent, '1');
  });

  await t('sec-F2: fuldt lager fra første streg og plads frigjort, mens appen var skjult: hele tegningen gemmes, når appen kommer frem', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    a.fanget.v.vedStreg(streg(2));
    await vent(1000);
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt, fordi der ikke er mere plads/);
    synlighed(a, 'hidden');                   // den voksne går til Indstillinger (gemmet fejler stadig) …
    await vent(50);
    lager.fuld = false;                       // … og frigør plads
    synlighed(a, 'visible');
    await vent(100);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]], 'tegningen blev ikke gemt, da appen kom frem');
    tryk(a, 'Hjem');
    await vent(200);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]]);
  });

  await t('sec-F2: fuldt lager, plads frigjort og Hjem uden ny ændring: Hjem gemmer igen, og en ny udgave genindlæses bagefter', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const sw = lavSw();
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    let gemtVedGenindlaesning = null;
    a.ctx.location.reload = () => { a.ctx.location.genindlaest++; gemtVedGenindlaesning = gemteStreger(idb); };
    await tilTegning(a);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(2));
    await vent(1000);                         // gemmet af sig selv fejler
    lager.fuld = false;                       // pladsen frigøres, uden at appen skjules
    tryk(a, 'Hjem');
    await vent(200);
    assert.strictEqual(a.ctx.location.genindlaest, 1, 'Hjem prøvede ikke at gemme igen (ingen genindlæsning)');
    assert.deepStrictEqual(gemtVedGenindlaesning, [[1, 2]], 'genindlæst, før streg 2 var gemt');
  });

  await t('sec-F2: kan en tegning stadig ikke gemmes, åbner «vælg tegning» den nyeste udgave, så intet overskrives bagefter', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    lager.fuld = true;                        // fuldt lager: der kan læses, men ikke skrives
    a.fanget.v.vedStreg(streg(2));
    tryk(a, 'Hjem');
    await vent(100);
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(100); tryk(a, 'T-rex'); await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg');
    assert.strictEqual(a.fanget.v.streger().length, 2, 'kladden blev åbnet uden streg 2');
    lager.fuld = false;
    a.fanget.v.vedStreg(streg(3));
    await vent(1000);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2, 3]]);
  });

  await t('sec-F2: et fejlet gem, der senere afløses af et gem, der lykkes, prøves ikke igen oven i det nye', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(2));
    await vent(1000);                         // gemmet af [1, 2] fejler
    lager.fuld = false;
    a.fanget.v.vedStreg(streg(3));
    await vent(1000);                         // gemmet af [1, 2, 3] lykkes
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2, 3]]);
    synlighed(a, 'hidden');                   // gemmer [1, 2, 3] igen
    await vent(100);
    synlighed(a, 'visible');                  // appen kommer frem: intet ugemt at prøve igen
    await vent(100);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2, 3]], 'den ældre kopi overskrev det nyere gem');
  });

  await t('sec-F2: en ny udgave genindlæses ikke, så længe en anden tegning ikke er gemt', async () => {
    const idb = lavFalskIdb();
    const sw = lavSw();
    let foersteId = null;
    let afvis = true;                         // lageret afviser den første tegning (A), men tager imod andre
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;
      ctx.Gem.gem = (r) => {
        foersteId = foersteId || r.id;
        return afvis && r.id === foersteId ? Promise.reject(domFejl('QuotaExceededError', 'The quota has been exceeded.')) : gem(r);
      };
    } });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');                          // A bliver ikke gemt
    await vent(100);
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(100); tryk(a, 'T-rex'); await vent(100);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedStreg(streg(2));            // en ny tegning (B), som gemmes fint
    tryk(a, 'Hjem');
    await vent(200);
    assert.strictEqual(idb.data.size, 1, 'tegning B blev ikke gemt');
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst, selvom tegning A ikke var gemt');
    afvis = false;
    synlighed(a, 'visible');
    await vent(100);
    assert.strictEqual(idb.data.size, 2, 'tegning A blev ikke gemt, da appen kom frem');
  });

  await t('sec-F2: tegner barnet videre på B, mens gemUgemt gemmer A, skrives B\'s ældre kopi ikke oven på det nyere gem', async () => {
    const TO = { farvelaeg: [{ id: 't-rex', tema: 'dino', niveau: 1, navn: 'T-rex', fil: 'motiver/a.svg' },
      { id: 'stego', tema: 'dino', niveau: 1, navn: 'Stego', fil: 'motiver/b.svg' }], trin: [] };
    const lagret = (idb) => [...idb.data.values()].map((r) => r.motiv + ':' + r.streger.map((s) => s.pkt[0]).join(',')).sort();
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const aabn = idb.open;
    let forsinkelse = 0;
    idb.open = function () {                  // genåbningen kan tage tid (iOS efter baggrunden)
      const indre = aabn.call(idb);
      const ydre = { result: null, error: null };
      const d = forsinkelse;
      indre.onupgradeneeded = () => { ydre.result = indre.result; if (ydre.onupgradeneeded) ydre.onupgradeneeded(); };
      indre.onsuccess = () => setTimeout(() => { ydre.result = indre.result; if (ydre.onsuccess) ydre.onsuccess(); }, d);
      indre.onerror = () => { ydre.error = indre.error; if (ydre.onerror) ydre.onerror(); };
      return ydre;
    };
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TO, tegning: true });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));            // tegning A
    tryk(a, 'Hjem'); await vent(200);
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(200); tryk(a, 'Stego'); await vent(100);
    a.fanget.v.vedStreg(streg(10));           // tegning B
    await vent(1000);
    synlighed(a, 'hidden');                   // B's gem fejler igen: A og B er ikke gemt
    await vent(100);
    assert.deepStrictEqual(lagret(idb), []);
    lager.fuld = false;                       // en voksen har frigjort plads,
    idb.tabForbindelse();                     // iOS mistede forbindelsen i baggrunden,
    forsinkelse = 1500;                       // og genåbningen tager 1,5 s
    synlighed(a, 'visible');                  // gemUgemt går i gang med A og B
    await vent(100);
    a.fanget.v.vedStreg(streg(11));           // barnet tegner videre på B, mens A gemmes
    await vent(3000);
    tryk(a, 'Hjem');
    await vent(300);
    assert.deepStrictEqual(lagret(idb), ['stego:10,11', 't-rex:1'], 'streg 11 blev overskrevet af B\'s ældre kopi');
  });

  // Gemmes der kun i hukommelsen, ville en genindlæsning slette sessionens tegninger uden varsel (sec-F1).
  await t('sec-F1: gemmes der kun i hukommelsen, genindlæser en ny udgave aldrig appen (hverken ved Hjem eller på forsiden)', async () => {
    const sw = lavSw();
    const idb = { open() {                    // IndexedDB fejler hver gang (som iOS' «Internal error opening backing store»)
      const req = {};
      setTimeout(() => { req.error = domFejl('UnknownError', 'Internal error opening backing store for indexedDB.open.'); if (req.onerror) req.onerror(); }, 0);
      return req;
    } };
    const a = startApp({ idb, sw, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    assert.strictEqual(a.ctx.Gem.status.kunHukommelse, true);
    sw.lyttere.send('controllerchange');      // appens første installation
    sw.lyttere.send('controllerchange');      // en ny udgave
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');
    await vent(100);
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst ved Hjem: tegningen i hukommelsen er væk');
    sw.lyttere.send('controllerchange');      // endnu en udgave, mens barnet står på forsiden
    await vent(100);
    assert.strictEqual(a.ctx.location.genindlaest, 0, 'genindlæst på forsiden');
    assert.strictEqual((await a.ctx.Gem.alle()).length, 1);
  });

  // Med IndexedDB's rækkefølge (en læsning venter på ældre skrivninger) kan Mine tegninger ikke læse, mens Hjem-gemmet
  // hænger. Skærmen må ikke sige «ingen tegninger», og stregen må ikke gå tabt, når lageret svarer igen (cr-4, sec-F4).
  await t('A2/L3: hænger Hjem-gemmet, siger Mine tegninger ikke «ingen tegninger», og streg 2 er gemt, når lageret svarer igen', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true,
      foer: (ctx) => { ctx.Gem._TIDSGRAENSE.transaktionMs = 100; } });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);                         // streg 1 gemt af sig selv
    a.fanget.v.vedStreg(streg(2));
    idb.txHæng = true;
    tryk(a, 'Hjem');                          // gemmet af streg 2 hænger …
    await vent(20);
    idb.txHæng = false;                       // … og holdes; nye kald svarer igen
    tryk(a, 'Mine tegninger');
    await vent(600);
    assert.strictEqual(a.document.body.dataset.skaerm, 'galleri');
    assert.strictEqual(find(a.elementer.app, (e) => e.className === 'tom'), null, 'Mine tegninger sagde «ingen tegninger»');
    assert.match(a.elementer.fejltekst.textContent, /svarer ikke/);
    idb.slipTx();                             // den hængende skrivning lander
    await vent(300);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]], 'streg 2 gik tabt');
    tryk(a, 'Hjem'); await vent(100); tryk(a, 'Mine tegninger'); await vent(200);
    const gitter = find(a.elementer.app, (e) => e.className === 'gitter');
    assert.deepStrictEqual(gitter.children.map((e) => e.attrs['aria-label']), ['T-rex']);
  });

  await t('cr-3c G2: kan en tegning stadig ikke gemmes, åbner Mine tegninger den nyeste udgave, så intet overskrives bagefter', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    lager.fuld = true;                        // fuldt lager: der kan læses, men ikke skrives
    a.fanget.v.vedStreg(streg(2));
    tryk(a, 'Hjem');                          // gemmet af [1, 2] fejler: kopien står i ugemt
    await vent(100);
    tryk(a, 'Mine tegninger'); await vent(200);
    tryk(a, 'T-rex'); await vent(100);
    // Spredt ind i et array her: appens arrays kommer fra vm-konteksten og har en anden prototype.
    assert.deepStrictEqual([...a.fanget.v.streger()].map((s) => s.pkt[0]), [1, 2], 'galleriet åbnede tegningen uden streg 2');
    lager.fuld = false;
    a.fanget.v.vedStreg(streg(3));
    await vent(1000);
    tryk(a, 'Hjem'); await vent(200);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2, 3]], 'streg 2 blev overskrevet');
  });

  await t('cr-3c G1: lander gemUgemt\'s ældre kopi efter et nyere gem, der fejlede, bliver den nyere kopi i ugemt og gemmes', async () => {
    const TO = { farvelaeg: [{ id: 'stego', tema: 'dino', niveau: 1, navn: 'Stego', fil: 'motiver/b.svg' }], trin: [] };
    const lagret = (idb) => [...idb.data.values()].map((r) => r.motiv + ':' + r.streger.map((s) => s.pkt[0]).join(',')).sort();
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TO, tegning: true });
    await vent(); tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(100); tryk(a, 'Stego'); await vent(100);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(10));
    await vent(1000);                         // K1 (streg 10) fejler: tegningen står i ugemt
    lager.fuld = false;
    idb.txHæng = true;                        // gemUgemt's skrivning af K1 hænger …
    synlighed(a, 'visible');
    await vent(50);
    idb.txHæng = false;                       // … og holdes, til slipTx()
    idb.lukForbindelse();                     // forbindelsen lukkes, og genåbningen fejler
    idb.aabnFejler = true;
    a.fanget.v.vedStreg(streg(11));           // barnet tegner videre: K2 (streg 10, 11) fejler hurtigt → ugemt
    await vent(1000);
    idb.aabnFejler = false;
    idb.slipTx();                             // K1 lander nu; K2 må ikke forsvinde fra ugemt
    await vent(200);
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ blev skjult, selvom streg 11 ikke er gemt');
    synlighed(a, 'visible');                  // næste forsøg gemmer K2
    await vent(300);
    assert.deepStrictEqual(lagret(idb), ['stego:10,11'], 'streg 11 blev aldrig gemt');
  });

  // ---------- ui-F2 / sec-F3: ⚠ «ikke gemt» står, præcis så længe en tegning mangler sit gem ----------
  const vistAdvarsel = (a) => !a.elementer.advarsel.hidden;
  await t('ui-F2: lykkes et gem på samme tegning efter et fejlet gem, skjules ⚠ «ikke gemt»', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    await vent(1000);
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt, fordi der ikke er mere plads/);
    a.elementer.advarsel.lyttere.send('click');   // den voksne åbner boblen
    assert.strictEqual(a.elementer.fejltekst.hidden, false);
    lager.fuld = false;                       // der er plads igen
    a.fanget.v.vedStreg(streg(2));
    await vent(1000);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]]);
    assert.strictEqual(vistAdvarsel(a), false, '⚠ siger stadig «ikke gemt», selvom tegningen er gemt');
    assert.strictEqual(a.elementer.fejltekst.hidden, true, 'boblen står stadig åben');
    a.vinduesLyttere.send('error', { error: new TypeError('undefined is not an object') });
    assert.strictEqual(a.elementer.fejltekst.textContent, 'Noget gik galt. Luk appen helt, og åbn den igen. (TypeError)');
  });

  await t('sec-F3: lykkes et gem af en anden tegning, mens den første stadig ikke er gemt, bliver ⚠ «ikke gemt» stående', async () => {
    const idb = lavFalskIdb();
    let foersteId = null;
    let afvis = true;                         // lageret afviser den første tegning (A), men tager imod andre
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;
      ctx.Gem.gem = (r) => {
        foersteId = foersteId || r.id;
        return afvis && r.id === foersteId ? Promise.reject(domFejl('QuotaExceededError', 'The quota has been exceeded.')) : gem(r);
      };
    } });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');                          // A bliver ikke gemt
    await vent(100);
    tryk(a, 'Farvelæg'); await vent(); tryk(a, 'Dinosaurer'); await vent(100); tryk(a, 'T-rex'); await vent(100);
    a.fanget.v.vedStreg(streg(2));            // en ny tegning (B), som gemmes fint
    await vent(1000);
    assert.strictEqual(idb.data.size, 1, 'tegning B blev ikke gemt');
    assert.strictEqual(vistAdvarsel(a), true, '⚠ forsvandt, selvom tegning A ikke er gemt');
    a.vinduesLyttere.send('error', { error: new TypeError('Load failed') });
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt/, 'en ligegyldig fejl skjulte, at A ikke er gemt');
    afvis = false;                            // lageret tager imod A igen
    synlighed(a, 'visible');                  // appen kommer frem og prøver A igen
    await vent(100);
    assert.strictEqual(idb.data.size, 2, 'tegning A blev ikke gemt');
    assert.strictEqual(vistAdvarsel(a), false, '⚠ står stadig, selvom alle tegninger nu er gemt');
  });

  // ---------- v0.2.12 (LAV-fund fra review 3c) ----------
  // G3: kan motivet ikke hentes (uden net, 404), må barnet ikke stå på en tom skærm: der er altid en Hjem-knap.
  await t('G3: kan motivet ikke hentes, har farvelæg-skærmen en Hjem-knap (og ⚠), og den fører hjem', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true,
      foer: (ctx) => { ctx.Tegn.hentMotiv = () => Promise.reject(new Error('Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.')); } });
    await tilTegning(a);
    await vent();
    const hjem = find(a.elementer.app, (e) => e.attrs['aria-label'] === 'Hjem');
    assert.ok(hjem, 'farvelæg-skærmen har ingen Hjem-knap, når motivet ikke kan hentes');
    assert.strictEqual(hjem.tagName, 'BUTTON');
    assert.ok(find(hjem, (e) => e.attrs.class === 'ikon'), 'Hjem-knappen har intet ikon');
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.fejltekst.textContent, /billede kunne ikke hentes/);
    tryk(a, 'Hjem');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'Hjem førte ikke til forsiden');
  });

  // Forsidens tal skal passe, også når et gem lander, efter at forsiden har talt (Hjem-gemmet eller gemUgemt).
  const antalPaaForsiden = (a) => find(a.elementer.app, (e) => e.className === 'antal').textContent;
  await t('LAV 7: gemmer gemUgemt en tegning, mens forsiden er fremme, tælles tallet igen', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');                          // gemmet fejler: forsiden tæller 0, og tegningen står i ugemt
    await vent(100);
    assert.strictEqual(antalPaaForsiden(a), '');
    lager.fuld = false;
    synlighed(a, 'visible');                  // appen kommer frem: gemUgemt gemmer tegningen
    await vent(100);
    assert.deepStrictEqual(gemteStreger(idb), [[1]], 'tegningen blev ikke gemt');
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside');
    assert.strictEqual(antalPaaForsiden(a), '1', 'forsidens tal blev ikke opdateret efter gemUgemt');
  });

  await t('LAV 7: lander Hjem-gemmet, efter at forsiden har talt, tælles tallet igen', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;                // et langsomt lager: hvert gem tager 150 ms
      ctx.Gem.gem = (r) => vent(150).then(() => gem(r));
    } });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');
    await vent(50);
    assert.strictEqual(antalPaaForsiden(a), '', 'forudsætningen: forsiden talte, før gemmet landede');
    await vent(300);
    assert.strictEqual(antalPaaForsiden(a), '1', 'forsidens tal blev ikke opdateret, da Hjem-gemmet landede');
  });

  await t('LAV 7: forlader barnet forsiden, mens den tæller, kommer der ingen fejl', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    let slipGem = null;
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;                // gemUgemt's gem venter, til testen slipper det
      ctx.Gem.gem = (r) => (lager.fuld ? gem(r) : new Promise((ok) => { slipGem = () => ok(gem(r)); }));
    } });
    await tilTegning(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');                          // gemmet fejler: tegningen står i ugemt
    await vent(100);
    tryk(a, 'Farvelæg');
    await vent();
    lager.fuld = false;
    tryk(a, 'Hjem');                          // forsiden venter på gemUgemt …
    await vent(20);
    tryk(a, 'Farvelæg');                      // … og barnet går videre, før optællingen
    slipGem();
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'temaer');
    assert.deepStrictEqual(gemteStreger(idb), [[1]]);
    assert.doesNotMatch(a.elementer.fejltekst.textContent, /TypeError/, 'optællingen fejlede: ' + a.elementer.fejltekst.textContent);
    assert.ok(!a.konsol.fejl.some((f) => /TypeError/.test(f)), 'TypeError i konsollen: ' + a.konsol.fejl.join(' | '));
  });

  // ---------- «Tegn med mig» (laer.js og lektioner.js) ----------
  const LEK_STREG = { vaerktoej: 'pensel', farve: '#3b2a1d', bredde: 10, pkt: [100, 100, 0.5, 300, 300, 0.5] };
  // En gemt lektionstegning af den lille dino, lagt på «disken», før appen starter.
  function gemtLektion(idb, ekstra) {
    const rec = Object.assign({ format: 1, id: 'lek-1', slags: 'trin', motiv: 'lille-dino', oprettet: 1, aendret: 1,
      faerdig: false, felter: {}, streger: [] }, ekstra);
    idb.data.set(rec.id, rec);
    return rec;
  }
  // Spanden kan ikke laves: sådan fejler canvas på iPad'en, når hukommelsen er brugt op (getContext svarer null).
  const kanIkkeFylde = (ctx) => {
    ctx.Laer.lavFyld = () => { throw new TypeError("null is not an object (evaluating 'ctx.getImageData')"); };
  };
  // Skærmen fejlede: barnet står ikke på en tom skærm, men har læreren og en Hjem-knap, der fører hjem; ⚠ siger hvorfor.
  async function tjekNoedflade(a, navn) {
    assert.strictEqual(a.document.body.dataset.skaerm, navn);
    const hjem = find(a.elementer.app, (e) => e.attrs['aria-label'] === 'Hjem');
    assert.ok(hjem, navn + ': ingen Hjem-knap, barnet står på en tom skærm');
    assert.strictEqual(hjem.tagName, 'BUTTON');
    assert.ok(find(a.elementer.app, (e) => e.tagName === 'IMG' && /laerer-dino/.test(e.src)), navn + ': læreren mangler');
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.fejltekst.textContent, /\(TypeError\)/);
    tryk(a, 'Hjem');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside', 'Hjem førte ikke til forsiden');
  }

  await t('M1: kan spanden ikke laves, når barnet farver videre, får Farv læreren og en Hjem-knap', async () => {
    const idb = lavFalskIdb();
    gemtLektion(idb, { felter: { p200300: '#ffd43b' }, streger: [LEK_STREG] });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true, foer: kanIkkeFylde });
    await vent(); tryk(a, 'Tegn med mig'); await vent(100); tryk(a, 'Lille dino'); await vent(100);
    await tjekNoedflade(a, 'farv');
    assert.deepStrictEqual(idb.data.get('lek-1').felter, { p200300: '#ffd43b' }, 'den gemte tegning blev ændret');
  });

  await t('M1: kan spanden ikke laves, når en færdig tegning vises frem, får Vis frem læreren og en Hjem-knap', async () => {
    const idb = lavFalskIdb();
    gemtLektion(idb, { faerdig: true, felter: { p200300: '#ffd43b' }, streger: [LEK_STREG] });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true, foer: kanIkkeFylde });
    await vent(); tryk(a, 'Mine tegninger'); await vent(100); tryk(a, 'Lille dino'); await vent(100);
    await tjekNoedflade(a, 'vis');
  });

  // Forside → Tegn med mig → Lille dino → Tegn på iPad (kræver startApp({ laer: true, tegning: true, indst: { tema: 'dino' } })).
  async function tilLektion(a) {
    await vent(); tryk(a, 'Tegn med mig'); await vent(100); tryk(a, 'Lille dino'); await vent(); tryk(a, 'Tegn på iPad');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'lektion', 'nåede ikke lektionen');
  }
  const antalGemte = (idb) => idb.data.size;

  await t('M3: fejler gemmet i en lektion, siger ⚠ det; Hjem prøver igen, og stregen gemmes, når der er plads', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await tilLektion(a);
    lager.fuld = true;
    a.fanget.v.vedStreg(streg(1));
    synlighed(a, 'hidden');                   // appen lægges væk: gemmer straks, og det fejler
    await vent(100);
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt, fordi der ikke er mere plads/);
    tryk(a, 'Hjem');                          // prøver igen ved afsked: fejler stadig
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'forside');
    assert.strictEqual(antalGemte(idb), 0);
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ forsvandt, selvom tegningen ikke er gemt');
    lager.fuld = false;
    synlighed(a, 'visible');                  // appen kommer frem: gemUgemt gemmer tegningen
    await vent(100);
    const gemt = [...idb.data.values()];
    assert.strictEqual(gemt.length, 1, 'lektionstegningen blev ikke gemt');
    assert.strictEqual(gemt[0].slags, 'trin');
    assert.strictEqual(gemt[0].motiv, 'lille-dino');
    assert.deepStrictEqual(gemteStreger(idb), [[1]]);
    assert.strictEqual(a.elementer.advarsel.hidden, true, '⚠ står stadig, selvom tegningen nu er gemt');
    assert.strictEqual(antalPaaForsiden(a), '1');
  });

  await t('M3: fejler gemmet, når barnet trykker Færdig i Farv, bliver det på Farv uden fest; næste Færdig virker', async () => {
    const idb = lavFalskIdb();
    const lager = fuldtLager(idb);
    gemtLektion(idb, { felter: { p200300: '#ffd43b' }, streger: [LEK_STREG] });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await vent(); tryk(a, 'Tegn med mig'); await vent(100); tryk(a, 'Lille dino'); await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'farv', 'en farvet, ufærdig lektion åbnede ikke i Farv');
    await vent(450);                          // Farvs ✓ tager først imod efter dobbelttryk-pausen (L-4)
    lager.fuld = true;
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'farv', 'forlod Farv, selvom tegningen ikke blev gemt');
    assert.strictEqual(konfetti(a), 0, 'fest, selvom tegningen ikke blev gemt');
    assert.strictEqual(idb.data.get('lek-1').faerdig, false);
    assert.match(a.elementer.fejltekst.textContent, /^Tegningen blev ikke gemt, fordi der ikke er mere plads/);
    lager.fuld = false;
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'vis');
    assert.strictEqual(idb.data.get('lek-1').faerdig, true);
    assert.strictEqual(a.elementer.advarsel.hidden, true, '⚠ står stadig, selvom tegningen nu er gemt');
  });

  await t('M3: en ufærdig lektion har et mærke og fortsætter med barnets streger i samme tegning', async () => {
    const idb = lavFalskIdb();
    gemtLektion(idb, { streger: [streg(1)] });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await vent(); tryk(a, 'Tegn med mig'); await vent(100);
    const kort = (navn) => find(a.elementer.app, (e) => e.attrs['aria-label'] === navn);
    assert.ok(find(kort('Lille dino'), (e) => e.className === 'maerke'), 'den ufærdige lektion har intet mærke');
    assert.ok(!find(kort('Krone'), (e) => e.className === 'maerke'), 'en lektion uden tegning har et mærke');
    tryk(a, 'Lille dino');
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'lektion', 'fortsættelsen gik ikke direkte til trinene');
    assert.deepStrictEqual(Array.from(a.fanget.v.streger(), (x) => x.pkt[0]), [1], 'barnets streger er ikke med');
    a.fanget.v.vedStreg(streg(2));
    synlighed(a, 'hidden');
    await vent(100);
    assert.deepStrictEqual(gemteStreger(idb), [[1, 2]], 'fortsættelsen blev ikke gemt i samme tegning');
  });

  await t('Væggen på døren fyldes igen, når Hjem-gemmet lander, efter at forsiden har talt (som LAV 7)', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true,
      foer: (ctx) => {
        const gem = ctx.Gem.gem;              // et langsomt lager: hvert gem tager 150 ms
        ctx.Gem.gem = (r) => vent(150).then(() => gem(r));
      } });
    await tilLektion(a);
    a.fanget.v.vedStreg(streg(1));
    tryk(a, 'Hjem');
    await vent(50);
    const rammer = () => find(a.elementer.app, (e) => e.className === 'vaeg-mini').children.map((e) => e.className);
    assert.deepStrictEqual(rammer(), ['ramme ledig', 'ramme ledig', 'ramme ledig'], 'forudsætningen: forsiden læste før gemmet');
    await vent(300);
    assert.deepStrictEqual(rammer(), ['ramme', 'ramme ledig', 'ramme ledig'], 'væggen viste ikke tegningen, da gemmet landede');
    assert.strictEqual(antalPaaForsiden(a), '1');
  });

  await t('Et dobbelttryk på Næste springer ikke et trin over; efter pausen virker Næste igen', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await tilLektion(a);
    const nu = () => find(a.elementer.app, (e) => e.className === 'prikker').children.findIndex((e) => e.className === 'nu');
    const naeste = find(a.elementer.app, (e) => e.attrs['aria-label'] === 'Næste');
    await vent(450);
    assert.strictEqual(nu(), 0);
    assert.strictEqual(naeste.getAttribute('aria-disabled'), null, 'Næste er stadig spærret efter pausen');
    tryk(a, 'Næste');
    tryk(a, 'Næste');
    assert.strictEqual(nu(), 1, 'dobbelttrykket sprang et trin over');
    assert.strictEqual(naeste.getAttribute('aria-disabled'), 'true');
    await vent(450);
    tryk(a, 'Næste');
    assert.strictEqual(nu(), 2, 'Næste virkede ikke igen efter pausen');
  });

  // L-4: Farvs ✓ står, hvor Næste stod. Det andet tryk i et dobbelttryk på Næste i sidste trin må ikke gøre tegningen
  // færdig og springe Farv over.
  await t('L-4: et dobbelttryk på Næste i sidste trin trykker ikke Farvs ✓; efter pausen virker ✓', async () => {
    const idb = lavFalskIdb();
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await tilLektion(a);
    a.fanget.v.vedStreg(streg(1));
    const sidste = find(a.elementer.app, (e) => e.className === 'prikker').children.length - 1;
    for (let i = 0; i < sidste; i++) { await vent(450); tryk(a, 'Næste'); }
    await vent(450);
    tryk(a, 'Næste');
    await vent(50);                           // Farv er kommet frem, og det andet tryk lander
    assert.strictEqual(a.document.body.dataset.skaerm, 'farv', 'nåede ikke Farv');
    const faerdig = find(a.elementer.app, (e) => e.attrs['aria-label'] === 'Færdig');
    assert.strictEqual(faerdig.getAttribute('aria-disabled'), 'true', 'Farvs ✓ er ikke spærret, da Farv kom frem');
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'farv', 'dobbelttrykket gjorde tegningen færdig og sprang Farv over');
    await vent(400);
    assert.strictEqual(faerdig.getAttribute('aria-disabled'), null, 'Farvs ✓ er stadig spærret efter pausen');
    tryk(a, 'Færdig');
    await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'vis', 'Farvs ✓ virkede ikke efter pausen');
  });

  await t('Kan et billede ikke hentes (fx læreren offline), siger ⚠ hvilket', async () => {
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true });
    await vent();
    const laereren = find(a.elementer.app, (e) => e.tagName === 'IMG' && /laerer-dino/.test(e.src));
    assert.strictEqual(typeof laereren.onerror, 'function', 'billedet har ingen onerror: fejlen bliver slugt');
    laereren.onerror();
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.fejltekst.textContent, /^Billedet .*laerer-dino.* kunne ikke hentes/);
  });

  // ---------- L-5: værnene skiftNr og antalNr (review 01-12) ----------
  // En skærm, der fejler, efter at barnet er gået videre, må ikke lægge sin nødflade oven på den nye skærm. Her: to
  // tryk i galleriet i samme øjeblik, først en lektionstegning (Farv fejler, spanden kan ikke laves) og så en
  // farvelægning (venter på motivet). Farvs fejl kommer, mens farvelæg-skærmen er fremme og endnu er tom.
  await t('L-5: fejler en skærm, efter at barnet er gået videre, lægger den ingen nødflade på den nye skærm', async () => {
    const idb = lavFalskIdb();
    gemtLektion(idb, { felter: { p200300: '#ffd43b' }, streger: [LEK_STREG] });
    idb.data.set('f-1', { format: 1, id: 'f-1', slags: 'farvelaeg', motiv: 't-rex', oprettet: 2, aendret: 2, faerdig: false,
      felter: {}, streger: [] });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true, foer: (ctx) => {
      kanIkkeFylde(ctx);
      ctx.Tegn.hentMotiv = () => new Promise(() => {});   // farvelæg venter på motivet (og galleriets miniaturer)
    } });
    await vent(); tryk(a, 'Mine tegninger'); await vent(100);
    const flise = (navn) => find(a.elementer.app, (e) => e.attrs['aria-label'] === navn);
    const [lektionen, farvelaegningen] = [flise('Lille dino'), flise('T-rex')];
    assert.ok(lektionen && farvelaegningen, 'galleriet viser ikke begge tegninger');
    const klik = { type: 'click', preventDefault() {} };
    lektionen.lyttere.send('click', klik);
    farvelaegningen.lyttere.send('click', klik);
    await vent();
    assert.strictEqual(a.document.body.dataset.skaerm, 'farvelaeg');
    assert.strictEqual(find(a.elementer.app, (e) => e.attrs['aria-label'] === 'Hjem'), null,
      'Farvs nødflade ligger på farvelæg-skærmen');
    assert.match(a.elementer.fejltekst.textContent, /\(TypeError\)/, 'Farvs fejl blev ikke vist med ⚠');
  });

  // En ældre optælling, der lander efter en nyere, må ikke skrive sit forældede tal på forsiden. Her: forsidens
  // optælling læser, før Hjem-gemmet lander, men svaret kommer først, efter at gemmet har talt igen.
  await t('L-5: lander en ældre optælling efter en nyere, beholder forsiden det nyeste tal', async () => {
    let forsink = false;
    const a = startApp({ idb: lavFalskIdb(), indst: { tema: 'dino' }, motiver: TREX, tegning: true, foer: (ctx) => {
      const gem = ctx.Gem.gem;                // et langsomt lager: hvert gem tager 150 ms
      ctx.Gem.gem = (r) => vent(150).then(() => gem(r));
      const alle = ctx.Gem.alle;              // den første læsning efter «forsink» svarer først efter 300 ms
      ctx.Gem.alle = () => {
        const svar = alle();
        if (!forsink) return svar;
        forsink = false;
        return svar.then((x) => vent(300).then(() => x));
      };
    } });
    await tilTegning(a);
    a.fanget.v.vedStreg(streg(1));
    forsink = true;
    tryk(a, 'Hjem');                          // forsiden tæller (0 tegninger), men svaret kommer sent
    await vent(250);
    assert.strictEqual(antalPaaForsiden(a), '1', 'forudsætningen: gemmet landede og blev talt');
    await vent(250);                          // den ældre optælling (0) lander nu
    assert.strictEqual(antalPaaForsiden(a), '1', 'den ældre optælling overskrev forsidens tal');
  });

  // L-3: kan mål-billedet ikke hentes, siger ⚠ det med en tydelig tekst. decode() afviser bagefter med sin egen,
  // uklare fejl, og den må ikke skrive hen over den tydelige.
  await t('L-3: kan mål-billedet ikke hentes, overskriver decode()-fejlen ikke den tydelige tekst', async () => {
    const idb = lavFalskIdb();
    gemtLektion(idb, { faerdig: true });
    const a = startApp({ idb, indst: { tema: 'dino' }, motiver: TREX, tegning: true, laer: true, foer: (ctx) => {
      const lav = ctx.document.createElement;
      ctx.document.createElement = (tag) => {
        const e = lav(tag);
        if (tag !== 'img') return e;
        let src = '';
        e.naturalWidth = 0;
        e.decode = () => new Promise((ok, nej) => setTimeout(() => nej(new Error('The source image cannot be decoded.')), 30));
        Object.defineProperty(e, 'src', { get: () => src, set: (v) => {
          src = v;
          if (/^lektioner\//.test(v)) setTimeout(() => e.onerror && e.onerror({}), 0);
        } });
        return e;
      };
    } });
    await vent(); tryk(a, 'Mine tegninger'); await vent(100); tryk(a, 'Lille dino'); await vent(100);
    assert.strictEqual(a.document.body.dataset.skaerm, 'vis', 'nåede ikke Vis frem');
    assert.strictEqual(a.elementer.advarsel.hidden, false, '⚠ vises ikke');
    assert.match(a.elementer.fejltekst.textContent, /lille-dino\.png kunne ikke hentes/);
    assert.doesNotMatch(a.elementer.fejltekst.textContent, /decoded/, 'decode()-fejlen skrev hen over den tydelige tekst');
  });

  console.log((process.exitCode ? '✗' : '✓') + ' test-opstart: ' + ok + ' ok');
})();
