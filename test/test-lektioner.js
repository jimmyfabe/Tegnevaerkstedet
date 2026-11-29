// Tester lektionerne («Tegn med mig»): lektioner.js passer til lektioner/*.svg, billederne findes og gemmes til brug
// uden net, og lav-lektioner.js afviser filer, der ikke følger formatet.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');
const { laesLektion, laesSti } = require('../vaerktoej/lav-lektioner.js');

const ROD = path.join(__dirname, '..');
let ok = 0;
function t(navn, fn) {
  try { fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

t('lektioner.js passer til lektioner/*.svg, og billederne findes og står i FILER (lav-lektioner.js --tjek)', () => {
  const r = spawnSync(process.execPath, [path.join(ROD, 'vaerktoej', 'lav-lektioner.js'), '--tjek'], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr || r.stdout);
});

t('lektioner.js: hver lektion har et kendt tema, 2–9 trin med replikker og mindst ét målpunkt', () => {
  const ctx = {};
  ctx.self = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(ROD, 'lektioner.js'), 'utf8'), ctx);
  const L = ctx.LEKTIONER;
  assert.ok(Array.isArray(L) && L.length >= 2);
  const ider = new Set();
  for (const l of L) {
    assert.ok(!ider.has(l.id), 'to lektioner med id ' + l.id);
    ider.add(l.id);
    assert.ok(['dino', 'enhjorning'].includes(l.tema), l.id + ': tema ' + l.tema + ' har ingen lærer');
    assert.ok(l.trin.length >= 2 && l.trin.length <= 9, l.id);
    for (const t of l.trin) assert.ok(t.replik && (t.streger.length || t.cirkler.length), l.id);
    assert.ok(l.maal.froe.length >= 1, l.id);
    assert.ok(fs.existsSync(path.join(ROD, l.billede)), l.billede + ' mangler');
  }
  for (const tema of ['dino', 'enhjorning']) assert.ok(L.some((l) => l.tema === tema), 'ingen lektion til ' + tema);
});

t('lærernes billeder findes og står i FILER', () => {
  const sw = fs.readFileSync(path.join(ROD, 'sw.js'), 'utf8');
  for (const tema of ['dino', 'enhjorning']) {
    const f = 'billeder/laerer-' + tema + '.png';
    assert.ok(fs.existsSync(path.join(ROD, f)), f + ' mangler');
    assert.ok(sw.includes("'" + f + "'"), f + ' står ikke i FILER i sw.js');
  }
});

t('laesSti: kun absolutte M/L og et afsluttende Z', () => {
  assert.deepStrictEqual(laesSti('M1 2 L3 4 L5.5 6 Z'), { p: [[1, 2], [3, 4], [5.5, 6]], z: true });
  assert.deepStrictEqual(laesSti('M1 2 L3 4'), { p: [[1, 2], [3, 4]], z: false });
  for (const d of ['M1 2 C3 4 5 6 7 8', 'M1 2 l3 4', 'M1 2', 'L1 2 L3 4', 'M1 2 L3 4 Z L5 6', '']) {
    assert.throws(() => laesSti(d), d);
  }
});

t('laesLektion afviser filer, der ikke følger formatet', () => {
  const mappe = fs.mkdtempSync(path.join(os.tmpdir(), 'tv-lektion-'));
  const svg = (attrs, indhold) => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" data-navn="Prøve" ' +
    'data-tema="dino" data-niveau="1" data-farv="Farv den." ' + attrs + '>' + indhold + '</svg>';
  const trin = '<g class="trin" data-replik="Et."><path d="M10 10 L20 20"/></g><g class="trin" data-replik="To."><path d="M30 30 L40 40"/></g>';
  const maal = '<g class="maal"><circle cx="15" cy="15" r="6" fill="#ffd43b"/></g>';
  const proev = (navn, kilde) => {
    const f = path.join(mappe, navn + '.svg');
    fs.writeFileSync(f, kilde);
    return () => laesLektion(f);
  };
  try {
    const god = proev('god', svg('', trin + maal))();
    assert.strictEqual(god.trin.length, 2);
    assert.deepStrictEqual(god.maal, { inde: null, froe: [[15, 15, '#ffd43b']] });
    assert.throws(proev('uden-maal', svg('', trin)), /maal/);
    assert.throws(proev('et-trin', svg('', '<g class="trin" data-replik="Et."><path d="M1 1 L2 2"/></g>' + maal)), /2–9 trin/);
    assert.throws(proev('kurve', svg('', trin.replace('L20 20', 'Q5 5 20 20') + maal)), /M\/L\/Z/);
    assert.throws(proev('udenfor', svg('', trin.replace('L20 20', 'L2000 20') + maal)), /uden for papiret/);
    assert.throws(proev('ukendt-tema', svg('', trin + maal).replace('data-tema="dino"', 'data-tema="biler"')), /tema/);
    assert.throws(proev('uden-replik', svg('', trin.replace('data-replik="Et."', '') + maal)), /replik/);
    assert.throws(proev('script', svg('', trin + maal + '<script>x()</script>')), /andet end grupper/);
    assert.throws(proev('Store-Bogstaver', svg('', trin + maal)), /filnavnet/);
    assert.throws(proev('viewbox', svg('', trin + maal).replace('0 0 1000 800', '0 0 100 80')), /viewBox/);
  } finally {
    fs.rmSync(mappe, { recursive: true, force: true });
  }
});

console.log((process.exitCode ? '✗' : '✓') + ' test-lektioner: ' + ok + ' ok');
