// Tester ⚠-boblen i app.js sammen med den rigtige pensel i tegn.js i Node: et tryk uden for den åbne boble lukker den
// og gør ikke andet — heller ikke når flere fingre (eller en håndflade og blyanten) lander i samme greb.
// app.js' egen kode for boblen (fra «function lukFejltekst()» til «function nyMotivInfo») køres ordret med et lille
// falsk DOM. Hændelser går som i browseren: document (capture) → målet og dets forældre → document → vinduet.
// Uret styres af testen (tid, gaa), så spandens timer (ANDEN_FINGER_MS) og hændelsernes timeStamp passer sammen.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

global.self = global;
let tid = 1000;
global.performance = { now: () => tid };
const timere = [];
global.setTimeout = (f, ms) => { const h = { f, ved: tid + (ms || 0) }; timere.push(h); return h; };
global.clearTimeout = (h) => { const i = timere.indexOf(h); if (i >= 0) timere.splice(i, 1); };
function gaa(ms) {
  const slut = tid + ms;
  for (;;) {
    const naeste = timere.filter((h) => h.ved <= slut).sort((a, b) => a.ved - b.ved)[0];
    if (!naeste) break;
    timere.splice(timere.indexOf(naeste), 1);
    tid = Math.max(tid, naeste.ved);
    naeste.f();
  }
  tid = slut;
}
const vindue = {};
global.addEventListener = (type, f) => { (vindue[type] = vindue[type] || new Set()).add(f); };
global.removeEventListener = (type, f) => { if (vindue[type]) vindue[type].delete(f); };
require('../tegn.js');
const Tegn = global.Tegn;

const KODE = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const FRA = KODE.indexOf('function lukFejltekst()');
const TIL = KODE.indexOf('function nyMotivInfo');
if (FRA < 0 || TIL < FRA) throw new Error('fandt ikke boblens kode i app.js (lukFejltekst … nyMotivInfo)');
const BOBLE = KODE.slice(FRA, TIL);

function lavNode(navn, mor) {
  const n = { navn, mor, lyttere: {}, hidden: false, attrs: {}, fokus: 0,
    contains(x) { for (let p = x; p; p = p.mor) if (p === n) return true; return false; },
    addEventListener(type, f) { (n.lyttere[type] = n.lyttere[type] || []).push(f); },
    removeEventListener(type, f) { if (n.lyttere[type]) n.lyttere[type] = n.lyttere[type].filter((x) => x !== f); },
    setAttribute(k, v) { n.attrs[k] = String(v); },
    getAttribute(k) { return k in n.attrs ? n.attrs[k] : null; },
    focus() { n.fokus++; },
  };
  return n;
}

// body > app > [canvas, knapA, knapB]; body > advarsel; body > fejltekst. valg: { aaben, vaerktoej, kunPen }.
function byg(valg) {
  const v = valg || {};
  const capture = {};
  const boble = {};
  const document = {
    addEventListener(type, f, c) { const l = c === true || (c && c.capture) ? capture : boble; (l[type] = l[type] || []).push(f); },
    removeEventListener() {},
  };
  const body = lavNode('body', null);
  document.body = body;
  const app = lavNode('app', body);
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, x) => { t[k] = x; return true; } });
  const canvas = Object.assign(lavNode('canvas', app), { width: 1800, height: 1440, getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 720 }), setPointerCapture() {} });
  ctx.canvas = canvas;
  const knapA = lavNode('knapA', app);
  const knapB = lavNode('knapB', app);
  const advarsel = lavNode('advarsel', body);
  const fejltekst = lavNode('fejltekst', body);
  fejltekst.hidden = !v.aaben;
  advarsel.attrs['aria-expanded'] = String(!!v.aaben);
  new Function('document', 'advarsel', 'fejltekst', BOBLE)(document, advarsel, fejltekst);

  const log = { streger: [], spand: [], klik: [] };
  const pensel = Tegn.lavPensel(canvas, {
    vaerktoej: () => v.vaerktoej || 'pensel', farve: () => '#e03131', bredde: () => 24, kunPenTegner: () => !!v.kunPen,
    streger: () => log.streger, vedStreg: (s) => log.streger.push(s), vedSpand: (x, y) => log.spand.push([x, y]),
    vedViskTryk: () => false,
  });
  knapA.addEventListener('click', () => log.klik.push('A'));
  knapB.addEventListener('click', () => log.klik.push('B'));

  // Sender en hændelse og svarer 'slugt', hvis appen stoppede den i capture, ellers 'igennem'.
  // o: { id, slags ('touch' | 'pen' | 'mouse'), x, y, detail, key, ts (hændelsens timeStamp; ellers uret) }
  function send(type, target, o) {
    const x = o || {};
    let stop = false;
    const e = { type, target, pointerId: x.id || 1, pointerType: x.slags || 'touch', button: 0,
      clientX: x.x || 300, clientY: x.y || 300, pressure: 0.5, timeStamp: x.ts === undefined ? tid : x.ts, key: x.key,
      detail: x.detail === undefined ? 1 : x.detail,
      preventDefault() {}, stopPropagation() { stop = true; } };
    for (const f of (capture[type] || []).slice()) f(e);
    if (stop) return 'slugt';
    for (let p = target; p && !stop; p = p.mor) for (const f of (p.lyttere[type] || []).slice()) f(e);
    if (!stop) for (const f of (boble[type] || []).slice()) f(e);
    if (!stop) for (const f of [...(vindue[type] || [])]) f(e);
    return 'igennem';
  }
  // En streg med én pointer: ned, fem flytninger med 16 ms imellem, op.
  function streg(id, slags, x0, y0) {
    const o = { id, slags };
    const r = send('pointerdown', canvas, Object.assign({ x: x0, y: y0 }, o));
    for (let i = 1; i <= 5; i++) { tid += 16; send('pointermove', canvas, Object.assign({ x: x0 + i * 20, y: y0 }, o)); }
    send('pointerup', canvas, Object.assign({ x: x0 + 100, y: y0 }, o));
    return r;
  }
  return { send, streg, log, canvas, knapA, knapB, body, advarsel, fejltekst, pensel, document };
}

// Hver test får sin egen pensel; den fjernes bagefter, så vinduets lyttere ikke hober sig op mellem testene.
let ok = 0;
function t(navn, valg, fn) {
  const d = byg(valg);
  try { fn(d); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
  d.pensel.fjern();
  gaa(1000);
}

// To fingre (knib), der begge flytter sig: finger 2 lander 20 ms efter finger 1.
function toFingreStreg(d) {
  const r1 = d.send('pointerdown', d.canvas, { id: 1, x: 200, y: 200 });
  tid += 20;
  const r2 = d.send('pointerdown', d.canvas, { id: 2, x: 600, y: 500 });
  for (let i = 1; i <= 5; i++) {
    tid += 16;
    d.send('pointermove', d.canvas, { id: 1, x: 200 - i * 20, y: 200 });
    d.send('pointermove', d.canvas, { id: 2, x: 600 + i * 20, y: 500 + i * 10 });
  }
  d.send('pointerup', d.canvas, { id: 1, x: 100, y: 200 });
  d.send('pointerup', d.canvas, { id: 2, x: 700, y: 550 });
  return [r1, r2];
}
// To fingre, der trykker (spanden): finger 2 lander 20 ms efter finger 1, begge løftes 60 ms senere.
function toFingreTryk(d) {
  d.send('pointerdown', d.canvas, { id: 1, x: 200, y: 200 });
  tid += 20;
  d.send('pointerdown', d.canvas, { id: 2, x: 600, y: 500 });
  tid += 60;
  d.send('pointerup', d.canvas, { id: 1, x: 200, y: 200 });
  d.send('pointerup', d.canvas, { id: 2, x: 600, y: 500 });
}

// ---------- M1: et greb med flere fingre, der lukker boblen, gør ikke andet ----------
t('M1: to fingre med penslen, der lukker boblen, tegner ingen streg', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  const [r1, r2] = toFingreStreg(d);
  gaa(500);
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  assert.deepStrictEqual([r1, r2], ['slugt', 'slugt'], 'en finger i det lukkende greb nåede papiret');
  assert.strictEqual(d.log.streger.length, 0, 'det lukkende greb tegnede en streg');
});

t('M1: to fingre med spanden, der lukker boblen, fylder intet', { aaben: true, vaerktoej: 'spand' }, (d) => {
  toFingreTryk(d);
  gaa(500);
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  assert.strictEqual(d.log.spand.length, 0, 'det lukkende greb fyldte et felt');
});

t('M1: et tryk 200 ms efter det lukkende greb tegner normalt', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  const lukket = tid;
  toFingreStreg(d);
  tid = lukket + 200;
  assert.strictEqual(d.streg(3, 'touch', 300, 300), 'igennem', 'trykket 200 ms senere blev slugt');
  gaa(500);
  assert.strictEqual(d.log.streger.length, 1, 'forventede præcis én streg: fra trykket 200 ms senere');
});

t('M1: et tryk med spanden 200 ms efter det lukkende greb fylder normalt', { aaben: true, vaerktoej: 'spand' }, (d) => {
  const lukket = tid;
  toFingreTryk(d);
  tid = lukket + 200;
  d.send('pointerdown', d.canvas, { id: 3, x: 300, y: 300 });
  tid += 60;
  d.send('pointerup', d.canvas, { id: 3, x: 300, y: 300 });
  gaa(500);
  assert.strictEqual(d.log.spand.length, 1, 'forventede præcis ét fyld: fra trykket 200 ms senere');
});

t('M1: første finger på en knap og anden på papiret: knappen trykkes ikke', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  tid += 20;
  d.send('pointerdown', d.canvas, { id: 2, x: 600, y: 500 });
  tid += 60;
  d.send('pointerup', d.canvas, { id: 2, x: 600, y: 500 });
  d.send('pointerup', d.knapA, { id: 1 });
  const r = d.send('click', d.knapA);
  assert.strictEqual(r, 'slugt', 'klikket på knappen fra det lukkende greb nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

t('M1: håndfladen lukker boblen, og blyanten 40 ms efter er samme greb (sluges)', { aaben: true, vaerktoej: 'pensel', kunPen: true }, (d) => {
  d.send('pointerdown', d.canvas, { id: 1, x: 500, y: 600 });
  tid += 40;
  assert.strictEqual(d.streg(2, 'pen', 200, 200), 'slugt', 'blyanten i det lukkende greb blev ikke slugt');
  d.send('pointerup', d.canvas, { id: 1, x: 500, y: 600 });
  assert.strictEqual(d.log.streger.length, 0);
});

t('M1: blyanten 200 ms efter håndfladen, der lukkede boblen, tegner', { aaben: true, vaerktoej: 'pensel', kunPen: true }, (d) => {
  const lukket = tid;
  d.send('pointerdown', d.canvas, { id: 1, x: 500, y: 600 });
  tid = lukket + 200;
  assert.strictEqual(d.streg(2, 'pen', 200, 200), 'igennem');
  d.send('pointerup', d.canvas, { id: 1, x: 500, y: 600 });
  assert.strictEqual(d.log.streger.length, 1, 'blyanten tegnede ikke');
});

// Musen har samme pointer-id fra klik til klik: et nyt klik er et nyt greb, også inden for 150 ms.
t('M1: musen kan klikke igen straks efter det klik, der lukkede boblen', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1, slags: 'mouse' });
  d.send('pointerup', d.knapA, { id: 1, slags: 'mouse' });
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket, der lukkede boblen, nåede knappen');
  tid += 50;
  assert.strictEqual(d.send('pointerdown', d.knapA, { id: 1, slags: 'mouse' }), 'igennem', 'næste klik med musen blev slugt');
  d.send('pointerup', d.knapA, { id: 1, slags: 'mouse' });
  d.send('click', d.knapA);
  assert.deepStrictEqual(d.log.klik, ['A']);
});

t('M1: ét tryk med åben boble lukker den og tegner intet', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  assert.strictEqual(d.streg(1, 'touch', 200, 200), 'slugt');
  gaa(500);
  assert.strictEqual(d.fejltekst.hidden, true);
  assert.strictEqual(d.advarsel.attrs['aria-expanded'], 'false');
  assert.strictEqual(d.log.streger.length, 0);
});

t('M1: ét tryk med spanden og åben boble lukker den og fylder intet', { aaben: true, vaerktoej: 'spand' }, (d) => {
  d.send('pointerdown', d.canvas, { id: 1 });
  tid += 60;
  d.send('pointerup', d.canvas, { id: 1 });
  gaa(500);
  assert.strictEqual(d.fejltekst.hidden, true);
  assert.strictEqual(d.log.spand.length, 0);
});

t('M1: med lukket boble går alt igennem: ét tryk tegner, to fingre tegner intet (tegn.js)', { aaben: false, vaerktoej: 'pensel' }, (d) => {
  assert.strictEqual(d.streg(1, 'touch', 200, 200), 'igennem');
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1, 'ét tryk med lukket boble tegnede ikke');
  assert.deepStrictEqual(toFingreStreg(d), ['igennem', 'igennem']);
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1, 'to fingre med lukket boble tegnede');
});

t('M1: ned på knap A og klik på knap B (fingeren gled) går igennem', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  assert.strictEqual(d.send('click', d.knapB), 'igennem');
  assert.deepStrictEqual(d.log.klik, ['B']);
});

t('M1: et tryk i boblen eller på ⚠ lukker den ikke og sluges ikke', { aaben: true }, (d) => {
  assert.strictEqual(d.send('pointerdown', d.fejltekst, { id: 1 }), 'igennem');
  tid += 300;
  assert.strictEqual(d.send('pointerdown', d.advarsel, { id: 2 }), 'igennem');
  assert.strictEqual(d.fejltekst.hidden, false);
});

// ---------- L2: et klik fra tastaturet (detail 0) sluges aldrig ----------
t('L2: tryk på baggrunden uden klik, derefter Mellemrum på en knap: ét klik', { aaben: true }, (d) => {
  d.send('pointerdown', d.body, { id: 1 });
  d.send('pointerup', d.body, { id: 1 });
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  tid += 500;
  assert.strictEqual(d.send('click', d.knapA, { detail: 0 }), 'igennem', 'klikket fra tastaturet blev slugt');
  assert.deepStrictEqual(d.log.klik, ['A']);
});

t('L2: et klik fra tastaturet på den knap, der lukkede boblen, går igennem; et klik med fingeren sluges', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  assert.strictEqual(d.send('click', d.knapA, { detail: 0 }), 'igennem', 'klikket fra tastaturet blev slugt');
  assert.deepStrictEqual(d.log.klik, ['A']);
  d.fejltekst.hidden = false;
  tid += 500;
  d.send('pointerdown', d.knapA, { id: 2 });
  assert.strictEqual(d.send('click', d.knapA, { detail: 1 }), 'slugt', 'klikket fra det lukkende tryk nåede knappen');
  assert.deepStrictEqual(d.log.klik, ['A']);
});

// ---------- LAV 3: hele det lukkende greb sluges, så længe det er nede (højst 2 s) ----------
// Tre fingre (en hånd): 0 ms (lukker), 20 ms og 200 ms, alle stadig nede; den tredje flytter sig.
function treFingre(d) {
  const t0 = tid;
  const r = [d.send('pointerdown', d.canvas, { id: 1, x: 200, y: 200 })];
  tid = t0 + 20; r.push(d.send('pointerdown', d.canvas, { id: 2, x: 400, y: 400 }));
  tid = t0 + 200; r.push(d.send('pointerdown', d.canvas, { id: 3, x: 600, y: 300 }));
  for (let i = 1; i <= 5; i++) { tid += 16; d.send('pointermove', d.canvas, { id: 3, x: 600 + i * 20, y: 300 }); }
  d.send('pointerup', d.canvas, { id: 3, x: 700, y: 300 });
  d.send('pointerup', d.canvas, { id: 2, x: 400, y: 400 });
  d.send('pointerup', d.canvas, { id: 1, x: 200, y: 200 });
  return r;
}
t('LAV 3: tre fingre ved 0, 20 og 200 ms med åben boble tegner ingen streg', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  assert.deepStrictEqual(treFingre(d), ['slugt', 'slugt', 'slugt'], 'en finger i det lukkende greb nåede papiret');
  gaa(300);
  assert.strictEqual(d.log.streger.length, 0, 'det lukkende greb tegnede en streg');
});

t('LAV 3: med lukket boble er tre fingre op til tegn.js (ingen sluges)', { aaben: false, vaerktoej: 'pensel' }, (d) => {
  assert.deepStrictEqual(treFingre(d), ['igennem', 'igennem', 'igennem']);
});

t('LAV 3: et tabt pointerup låser ikke: et tryk 2,1 s efter det lukkende tegner', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  const lukket = tid;
  d.send('pointerdown', d.canvas, { id: 1, x: 500, y: 600 });    // pointerup kommer aldrig
  tid = lukket + 1900;
  assert.strictEqual(d.send('pointerdown', d.canvas, { id: 2 }), 'slugt', 'et tryk, mens grebet stadig er nede, gik igennem');
  d.send('pointerup', d.canvas, { id: 2 });
  tid = lukket + 2100;
  assert.strictEqual(d.streg(3, 'touch', 200, 200), 'igennem', 'trykket 2,1 s senere blev slugt');
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1, 'trykket 2,1 s senere tegnede ikke');
});

t('LAV 3: et tabt pointerup i ét greb hænger ikke ved i det næste', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  d.send('pointerdown', d.canvas, { id: 1, x: 500, y: 600 });    // greb 1: pointerup kommer aldrig
  gaa(2500);
  d.send('pointerdown', d.advarsel, { id: 2 });                  // ⚠ åbner boblen igen
  d.send('pointerup', d.advarsel, { id: 2 });
  d.send('click', d.advarsel);
  assert.strictEqual(d.fejltekst.hidden, false, 'boblen åbnede ikke igen');
  tid += 500;
  const lukket = tid;
  d.send('pointerdown', d.canvas, { id: 3, x: 500, y: 600 });    // greb 2 lukker og løftes
  tid += 60;
  d.send('pointerup', d.canvas, { id: 3, x: 500, y: 600 });
  tid = lukket + 200;
  assert.strictEqual(d.streg(4, 'touch', 200, 200), 'igennem', 'greb 1\'s tabte pointer slugte et tryk efter greb 2');
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1);
});

t('LAV 3: pointercancel slipper grebet: et tryk 200 ms efter tegner', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  const lukket = tid;
  d.send('pointerdown', d.canvas, { id: 1, x: 500, y: 600 });
  tid += 50;
  d.send('pointercancel', d.canvas, { id: 1, x: 500, y: 600 });
  tid = lukket + 200;
  assert.strictEqual(d.streg(2, 'touch', 200, 200), 'igennem', 'trykket efter pointercancel blev slugt');
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1);
});

// ---------- LAV 6: de slugte mål glemmes ca. 1 s efter, at grebet er løftet ----------
t('LAV 6: et klik (detail 1) uden pointerdown 1,5 s efter et lukkende tryk går igennem', { aaben: true }, (d) => {
  d.send('pointerdown', d.body, { id: 1 });
  tid += 60;
  d.send('pointerup', d.body, { id: 1 });          // et tryk ved siden af knapperne: browseren sender intet klik
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  gaa(1500);
  assert.strictEqual(d.send('click', d.knapA, { detail: 1 }), 'igennem', 'klikket 1,5 s senere blev slugt');
  assert.deepStrictEqual(d.log.klik, ['A']);
});

t('LAV 6: klikket fra det lukkende tryk sluges, også når det kommer 0,9 s efter løftet', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  tid += 60;
  d.send('pointerup', d.knapA, { id: 1 });
  gaa(900);
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket 0,9 s efter løftet nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

t('LAV 6: et langt tryk (1,5 s) på en knap, der lukker boblen: klikket ved løftet sluges', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  gaa(1500);
  d.send('pointerup', d.knapA, { id: 1 });
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket efter det lange tryk nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

t('LAV 6: to fingre på en knap, den ene løftes straks og den anden efter 1,5 s: klikket ved løftet sluges', { aaben: true }, (d) => {
  d.send('pointerdown', d.knapA, { id: 1 });
  tid += 20;
  d.send('pointerdown', d.knapA, { id: 2 });
  tid += 60;
  d.send('pointerup', d.knapA, { id: 2 });          // uret må først starte, når hele grebet er løftet
  gaa(1420);
  d.send('pointerup', d.knapA, { id: 1 });
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket fra grebet nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

// R4-4: også de andre fingre i grebet tæller som «nede», ikke kun den lukkende. De to forløb løfter derfor den
// lukkende finger først.
t('R4-4: den lukkende finger løftes straks, finger 2 på en knap efter 1,5 s: klikket ved løftet sluges', { aaben: true }, (d) => {
  d.send('pointerdown', d.body, { id: 1 });
  tid += 20;
  d.send('pointerdown', d.knapA, { id: 2 });
  tid += 60;
  d.send('pointerup', d.body, { id: 1 });           // finger 2 er stadig nede: uret må ikke starte endnu
  gaa(1420);
  d.send('pointerup', d.knapA, { id: 2 });
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket fra grebet nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

t('R4-4: er den lukkende finger løftet, men finger 2 stadig nede, sluges en tredje finger 300 ms senere', { aaben: true }, (d) => {
  d.send('pointerdown', d.body, { id: 1 });
  tid += 20;
  d.send('pointerdown', d.canvas, { id: 2, x: 600, y: 500 });
  tid += 60;
  d.send('pointerup', d.body, { id: 1 });
  tid += 220;
  assert.strictEqual(d.send('pointerdown', d.canvas, { id: 3, x: 300, y: 300 }), 'slugt',
    'en finger fra hånden, der stadig hviler, nåede papiret');
  assert.deepStrictEqual(d.log.streger, []);
  assert.deepStrictEqual(d.log.spand, []);
});

t('LAV 6: et nyt lukkende greb glemmes ikke af det forrige grebs ur', { aaben: true }, (d) => {
  const t0 = tid;
  d.send('pointerdown', d.body, { id: 1 });
  tid += 60;
  d.send('pointerup', d.body, { id: 1 });          // uret for greb 1 slår til ved t0 + 1060
  gaa(440);
  d.send('pointerdown', d.advarsel, { id: 2 });    // ⚠ åbner boblen igen
  d.send('pointerup', d.advarsel, { id: 2 });
  d.send('click', d.advarsel);
  assert.strictEqual(d.fejltekst.hidden, false, 'boblen åbnede ikke igen');
  gaa(t0 + 900 - tid);
  d.send('pointerdown', d.knapA, { id: 3 });       // greb 2 lukker boblen og holdes forbi t0 + 1060
  gaa(300);
  d.send('pointerup', d.knapA, { id: 3 });
  assert.strictEqual(d.send('click', d.knapA), 'slugt', 'klikket fra greb 2 nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
});

// ---------- LAV 5: målene fra et tryk, der gik igennem, og fra hele det lukkende greb ----------
// Et tryk, der går igennem, glemmer målene fra det lukkende tryk (ellers sluges et klik på en knap, som ligger inde i
// det lukkende mål, fx baggrunden).
t('LAV 5: tryk på baggrunden uden klik, og 500 ms senere et fingertryk på knap A: klikket går igennem', { aaben: true }, (d) => {
  d.send('pointerdown', d.body, { id: 1 });
  tid += 60;
  d.send('pointerup', d.body, { id: 1 });          // et tryk ved siden af knapperne: browseren sender intet klik
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  gaa(440);
  assert.strictEqual(d.send('pointerdown', d.knapA, { id: 2 }), 'igennem', 'trykket på knap A blev slugt');
  tid += 60;
  d.send('pointerup', d.knapA, { id: 2 });
  assert.strictEqual(d.send('click', d.knapA, { detail: 1 }), 'igennem', 'klikket på knap A blev slugt');
  assert.deepStrictEqual(d.log.klik, ['A']);
});

// Alle mål i det lukkende greb huskes, ikke kun det første: finger 2 på en knap er også en del af grebet.
t('LAV 5: finger 1 på papiret lukker boblen, finger 2 på knap B 20 ms senere: klikket på knap B sluges', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  d.send('pointerdown', d.canvas, { id: 1, x: 200, y: 200 });
  tid += 20;
  assert.strictEqual(d.send('pointerdown', d.knapB, { id: 2 }), 'slugt', 'finger 2 i det lukkende greb gik igennem');
  tid += 60;
  d.send('pointerup', d.canvas, { id: 1, x: 200, y: 200 });
  d.send('pointerup', d.knapB, { id: 2 });
  assert.strictEqual(d.send('click', d.knapB), 'slugt', 'klikket på knap B fra det lukkende greb nåede knappen');
  assert.deepStrictEqual(d.log.klik, []);
  gaa(300);
  assert.strictEqual(d.log.streger.length, 0, 'det lukkende greb tegnede en streg');
});

// ---------- LAV 4: blandede tidsbaser (epoch-ms og ms siden sidens start) låser aldrig berøringen ----------
t('LAV 4: lukkende tryk ved timeStamp 1,7e12 og næste tryk ved 1e5: trykket tegner, og ⚠ kan trykkes', { aaben: true, vaerktoej: 'pensel' }, (d) => {
  d.send('pointerdown', d.canvas, { id: 1, ts: 1.7e12 });
  d.send('pointerup', d.canvas, { id: 1, ts: 1.7e12 + 60 });
  assert.strictEqual(d.fejltekst.hidden, true, 'boblen lukkede ikke');
  tid += 1000;
  assert.strictEqual(d.send('pointerdown', d.canvas, { id: 2, x: 200, y: 200, ts: 1e5 }), 'igennem', 'trykket blev slugt');
  for (let i = 1; i <= 5; i++) { tid += 16; d.send('pointermove', d.canvas, { id: 2, x: 200 + i * 20, y: 200, ts: 1e5 + i * 16 }); }
  d.send('pointerup', d.canvas, { id: 2, x: 300, y: 200, ts: 1e5 + 100 });
  gaa(300);
  assert.strictEqual(d.log.streger.length, 1, 'trykket tegnede ikke');
  tid += 1000;
  assert.strictEqual(d.send('pointerdown', d.advarsel, { id: 3, ts: 1e5 + 2000 }), 'igennem', 'trykket på ⚠ blev slugt');
  d.send('pointerup', d.advarsel, { id: 3, ts: 1e5 + 2060 });
  assert.strictEqual(d.send('click', d.advarsel, { ts: 1e5 + 2061 }), 'igennem', 'klikket på ⚠ blev slugt');
  assert.strictEqual(d.fejltekst.hidden, false, '⚠ åbnede ikke boblen');
});

console.log((process.exitCode ? '✗' : '✓') + ' test-boble: ' + ok + ' ok');
