// Tester de rene funktioner i laer.js («Tegn med mig»): spandens område, at fyldet kryber ind under stregerne (men
// aldrig over dem), maling, felt-nøglerne, lektionens linjer og talens fejlveje. Canvas, SVG og rigtig tale kræver en
// browser (test-e2e.js).
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const KILDE = fs.readFileSync(path.join(__dirname, '..', 'laer.js'), 'utf8');
const ctx = {};
ctx.self = ctx;
vm.createContext(ctx);
vm.runInContext(KILDE, ctx, { filename: 'laer.js' });
const L = ctx.Laer;
const { W, H, N } = L;

let ok = 0;
function t(navn, fn) {
  try { fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

// En grænse med en lukket firkant (streg 1 punkt tyk) fra (x0, y0) til (x1, y1).
function firkant(x0, y0, x1, y1, g) {
  g = g || new Uint8Array(N);
  for (let x = x0; x <= x1; x++) { g[y0 * W + x] = 1; g[y1 * W + x] = 1; }
  for (let y = y0; y <= y1; y++) { g[y * W + x0] = 1; g[y * W + x1] = 1; }
  return g;
}
const antal = (m, v) => m.reduce((a, x) => a + (x === v ? 1 : 0), 0);

t('omraade: indersiden af en lukket firkant er præcis dens punkter, og nøglen er områdets første punkt', () => {
  const g = firkant(100, 100, 200, 150);
  const o = L.omraade(g, 150, 120);
  assert.strictEqual(o.n, 99 * 49);
  assert.strictEqual(o.min, 101 * W + 101);
  assert.strictEqual(o.m[101 * W + 101], 1);
  assert.strictEqual(o.m[100 * W + 150], 0, 'stregen er ikke en del af området');
  assert.strictEqual(o.m[50 * W + 50], 0, 'området slap ud af firkanten');
});

t('omraade: samme område giver samme nøgle, uanset hvor der trykkes', () => {
  const g = firkant(300, 300, 420, 380);
  const a = L.omraade(g, 310, 310);
  const b = L.omraade(g, 410, 370);
  assert.strictEqual(a.min, b.min);
  const ude = L.omraade(g, 5, 5);
  assert.notStrictEqual(ude.min, a.min);
  assert.strictEqual(ude.n, N - a.n - (121 * 2 + 79 * 2), 'udenfor + indenfor + stregen skal være hele papiret');
});

t('omraade: et tryk på stregen fylder det nærmeste frie punkt (inden for 16), ellers intet', () => {
  const g = firkant(100, 100, 200, 150);
  const o = L.omraade(g, 100, 120);
  assert.ok(o && o.n > 0, 'et tryk på stregen gav intet område');
  const fuld = new Uint8Array(N).fill(1);
  assert.strictEqual(L.omraade(fuld, 500, 400), null);
  const tyk = new Uint8Array(N);
  for (let y = 360; y <= 440; y++) for (let x = 460; x <= 540; x++) tyk[y * W + x] = 1;
  assert.strictEqual(L.omraade(tyk, 500, 400), null, 'midt i en streg, der er tykkere end 2 × 16');
});

t('omraade: afviser forkert input og klemmer punkter uden for papiret ind', () => {
  assert.strictEqual(L.omraade(new Uint8Array(10), 1, 1), null);
  assert.strictEqual(L.omraade([], 1, 1), null);
  assert.strictEqual(L.omraade(new Uint8Array(N), NaN, 1), null);
  assert.strictEqual(L.omraade(new Uint8Array(N), 1, Infinity), null);
  const o = L.omraade(new Uint8Array(N), -50, 5000);
  assert.strictEqual(o.n, N);
  assert.strictEqual(o.min, 0);
});

t('udvid: fyldet kryber ind under stregen, men aldrig over den til den anden side', () => {
  const g = new Uint8Array(N);
  for (let y = 0; y < H; y++) for (let x = 500; x < 506; x++) g[y * W + x] = 1;   // en lodret streg, 6 tyk
  const o = L.omraade(g, 100, 100);
  assert.strictEqual(o.n, 500 * H);
  L.udvid(o.m, g, 8);
  assert.strictEqual(antal(o.m, 2), 6 * H, 'hele stregens bredde skulle være dækket');
  assert.strictEqual(o.m[100 * W + 506], 0, 'fyldet krøb over stregen');
  const o2 = L.omraade(g, 100, 100);
  L.udvid(o2.m, g, 3);
  assert.strictEqual(antal(o2.m, 2), 3 * H);
});

t('mal: farver området og gør det gennemsigtigt med null', () => {
  const data = new Uint8ClampedArray(N * 4);
  const m = new Uint8Array(N);
  m[7] = 1; m[8] = 2;
  L.mal(data, m, '#ff8000');
  assert.deepStrictEqual(Array.from(data.slice(28, 36)), [255, 128, 0, 255, 255, 128, 0, 255]);
  assert.deepStrictEqual(Array.from(data.slice(0, 4)), [0, 0, 0, 0]);
  L.mal(data, m, null);
  assert.deepStrictEqual(Array.from(data.slice(28, 36)), [0, 0, 0, 0, 0, 0, 0, 0]);
});

t('fraNoegle: kun vores egne nøgler («p» + indeks inden for papiret)', () => {
  assert.deepStrictEqual(Array.from(L.fraNoegle('p0')), [0, 0]);
  assert.deepStrictEqual(Array.from(L.fraNoegle('p' + (101 * W + 7))), [7, 101]);
  assert.deepStrictEqual(Array.from(L.fraNoegle('p' + (N - 1))), [W - 1, H - 1]);
  for (const k of ['p' + N, 'p1234567', 'krop', 'p-1', 'p1.5', '', null, undefined, 'p']) {
    assert.strictEqual(L.fraNoegle(k), null, String(k));
  }
});

const LEK = {
  trin: [
    { replik: 'a', streger: [{ p: [[0, 0], [10, 0], [10, 10]], z: true }, { p: [[5, 5], [6, 6]], z: false }], cirkler: [] },
    { replik: 'b', streger: [], cirkler: [[50, 60, 7]] },
  ],
};

t('linjer: en lukket sti slutter i sit startpunkt, prikker får deres radius, og til begrænser trinene', () => {
  const alle = L.linjer(LEK);
  assert.strictEqual(alle.length, 3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(alle[0].p)), [[0, 0], [10, 0], [10, 10], [0, 0]]);
  assert.strictEqual(alle[0].prik, 0);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(alle[1].p)), [[5, 5], [6, 6]]);
  assert.strictEqual(alle[2].prik, 7);
  assert.strictEqual(L.linjer(LEK, 1).length, 2);
  assert.strictEqual(L.linjer(LEK, 0).length, 0);
  assert.strictEqual(LEK.trin[0].streger[0].p.length, 3, 'lektionen selv blev ændret');
});

t('somStreger: lektionens linjer som gyldige penselstreger (gem.js godtager dem)', () => {
  const Gem = require('../gem.js');
  const s = L.somStreger(LEK);
  assert.strictEqual(s.length, 3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s[0])),
    { vaerktoej: 'pensel', farve: L.BLAEK, bredde: L.STREG, pkt: [0, 0, 0.5, 10, 0, 0.5, 10, 10, 0.5, 0, 0, 0.5] });
  assert.strictEqual(s[2].bredde, 14);
  for (const x of s) assert.ok(Gem.rensStreg(JSON.parse(JSON.stringify(x))), 'gem.js afviser ' + JSON.stringify(x));
});

// laer.js med en falsk tale: speak(u) får replikken, så testen kan lade den fejle (u.onerror), som enhedens stemme gør.
function medTale(speak) {
  const c = { speechSynthesis: { getVoices: () => [], addEventListener() {}, cancel() {}, speak },
    SpeechSynthesisUtterance: function (tekst) { this.text = tekst; } };
  c.self = c;
  vm.createContext(c);
  vm.runInContext(KILDE, c, { filename: 'laer.js' });
  return c.Laer;
}

t('sig: fejler talen, får vedFejl det; at vi selv afbryder, eller at enheden venter på et tryk, er ikke fejl', () => {
  const sagt = [];
  const fejl = [];
  medTale((u) => sagt.push(u)).sig('Hej!', (e) => fejl.push(e.message));
  assert.strictEqual(sagt.length, 1);
  assert.strictEqual(sagt[0].text, 'Hej!');
  for (const kode of ['interrupted', 'canceled', 'not-allowed']) sagt[0].onerror({ error: kode });
  assert.deepStrictEqual(fejl, [], 'en almindelig afbrydelse blev meldt som fejl');
  sagt[0].onerror({ error: 'synthesis-failed' });
  assert.strictEqual(fejl.length, 1, 'en fejlet replik blev slugt');
  assert.match(fejl[0], /^Læreren kunne ikke tale \(synthesis-failed\)/);
});

t('L-6: en talefejl uden fejlkode (nogle browsere) meldes ikke som «(undefined)»', () => {
  const sagt = [];
  const fejl = [];
  medTale((u) => sagt.push(u)).sig('Hej!', (e) => fejl.push(e.message));
  sagt[0].onerror({});
  sagt[0].onerror({ error: '' });
  assert.deepStrictEqual(fejl, [], 'en fejl uden kode blev meldt: ' + fejl.join(' | '));
});

t('sig: kaster talen, får vedFejl det (og uden vedFejl kaster sig ikke videre)', () => {
  const Lt = medTale(() => { throw new Error('ingen lyd'); });
  const fejl = [];
  Lt.sig('Hej!', (e) => fejl.push(e.message));
  assert.deepStrictEqual(fejl, ['ingen lyd']);
  assert.doesNotThrow(() => Lt.sig('Hej!'));
});

console.log((process.exitCode ? '✗' : '✓') + ' test-laer: ' + ok + ' ok');
