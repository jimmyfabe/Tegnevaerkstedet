// Tester penslen i tegn.js (Pointer Events) i Node med et falsk lærred og et ur, testen selv styrer.
// Hændelser sendes først til lærredet og bobler derefter op til vinduet, som i browseren.
'use strict';
const assert = require('assert');

global.self = global;
let tid = 1000;
global.performance = { now: () => tid };
// setTimeout følger også testens ur: gaa(ms) flytter tiden og kører de timere, der forfalder undervejs.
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

// Lærredet er 900 × 720 px på skærmen = 1000 × 800 enheder (1 px ≈ 1,11 enhed).
function lavLaerred() {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
  const lyttere = {};
  const canvas = {
    width: 1800, height: 1440, getContext: () => ctx,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 720 }),
    addEventListener: (type, f) => { (lyttere[type] = lyttere[type] || new Set()).add(f); },
    removeEventListener: (type, f) => { if (lyttere[type]) lyttere[type].delete(f); },
    setPointerCapture() {},
  };
  ctx.canvas = canvas;
  return { canvas, lyttere };
}

// vaerktoej: 'spand' | 'pensel' | 'visk'. Returnerer { pensel, log, send(type, id, x, y, { slags, kunVindue, primaer }) }.
// primaer = e.isPrimary (browserens «første berøring, mens ingen andre er nede»); udeladt = false.
function lavPensel(vaerktoej, kunPen) {
  const { canvas, lyttere } = lavLaerred();
  const log = { streger: [], spand: [], visk: [] };
  const pensel = Tegn.lavPensel(canvas, {
    vaerktoej: () => vaerktoej, farve: () => '#e03131', bredde: () => 24, kunPenTegner: () => kunPen !== false,
    streger: () => log.streger, vedStreg: (s) => log.streger.push(s), vedSpand: (x, y) => log.spand.push([x, y]),
    vedViskTryk: (x, y) => { log.visk.push([x, y]); return true; },
  });
  function send(type, id, x, y, valg) {
    const o = valg || {};
    const e = { type, pointerId: id, pointerType: o.slags || 'touch', button: 0, clientX: x, clientY: y, pressure: 0.5,
      isPrimary: !!o.primaer, preventDefault() {} };
    if (!o.kunVindue) for (const f of [...(lyttere[type] || [])]) f(e);
    for (const f of [...(vindue[type] || [])]) f(e);
  }
  return { pensel, log, send };
}

let ok = 0;
function t(navn, fn) {
  try { fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

// Et viskelæder-tryk: ned, et par små flytninger (rysten) med 30 ms imellem, op ved sidste punkt.
function viskTryk(ryst, varighed) {
  const { pensel, log, send } = lavPensel('visk');
  send('pointerdown', 1, 300, 300);
  for (const [dx, dy] of ryst) { tid += 30; send('pointermove', 1, 300 + dx, 300 + dy); }
  tid += Math.max(0, (varighed || 0) - 30 * ryst.length);
  const [lx, ly] = ryst.length ? ryst[ryst.length - 1] : [0, 0];
  send('pointerup', 1, 300 + lx, 300 + ly);
  pensel.fjern();
  return log;
}

t('C6: viskelæder-tryk uden rysten nulstiller feltet', () => {
  const log = viskTryk([], 80);
  assert.strictEqual(log.visk.length, 1);
  assert.strictEqual(log.streger.length, 0);
});

t('C6: viskelæder-tryk med 2–3 px rysten nulstiller feltet (ingen streg)', () => {
  const log = viskTryk([[2, 1], [3, 2]], 120);
  assert.strictEqual(log.visk.length, 1, 'feltet blev ikke nulstillet');
  assert.strictEqual(log.streger.length, 0, 'trykket blev gemt som en streg');
});

t('C6: rysten i flere retninger inden for ca. 10 px er stadig et tryk', () => {
  const log = viskTryk([[4, -3], [-5, 6], [8, 2], [-2, -9]], 200);
  assert.strictEqual(log.visk.length, 1);
  assert.strictEqual(log.streger.length, 0);
});

t('C6: et kort strøg med viskelæderet (40 px) er en streg', () => {
  const log = viskTryk([[10, 0], [20, 0], [30, 0], [40, 0]], 200);
  assert.strictEqual(log.visk.length, 0);
  assert.strictEqual(log.streger.length, 1);
});

t('C6: et langt, stille tryk (600 ms) er en streg, ikke et tryk', () => {
  const log = viskTryk([], 600);
  assert.strictEqual(log.visk.length, 0);
  assert.strictEqual(log.streger.length, 1);
});

// En streg med fingeren (eller blyanten: valg.slags): ned, 4 flytninger à 30 ms. Returnerer en funktion, der løfter.
function fingerStreg(send, id, x, y, valg) {
  const slags = { slags: (valg || {}).slags };
  send('pointerdown', id, x, y, valg);
  for (let i = 1; i <= 4; i++) { tid += 30; send('pointermove', id, x + i * 20, y + i * 10, slags); }
  return () => send('pointerup', id, x + 80, y + 40, slags);
}

t('C7: én finger med spanden fylder ét felt, der hvor den landede', () => {
  const { pensel, log, send } = lavPensel('spand');
  send('pointerdown', 1, 300, 300);
  tid += 80;
  send('pointerup', 1, 302, 301);
  assert.deepStrictEqual(log.spand, [[300, 300]]);
  pensel.fjern();
});

t('C7: håndflade uden blyant (to fingre inden for 150 ms) fylder intet med spanden', () => {
  const { pensel, log, send } = lavPensel('spand', false);
  send('pointerdown', 1, 300, 300);
  tid += 40;
  send('pointerdown', 2, 500, 420);
  tid += 60;
  send('pointerup', 1, 300, 300);
  send('pointerup', 2, 500, 420);
  assert.strictEqual(log.spand.length, 0, 'spanden fyldte ' + log.spand.length + ' felt(er)');
  // Bagefter virker én finger igen.
  tid += 500;
  send('pointerdown', 3, 200, 200);
  tid += 80;
  send('pointerup', 3, 200, 200);
  assert.deepStrictEqual(log.spand, [[200, 200]]);
  pensel.fjern();
});

t('C7: to hurtige tryk efter hinanden fylder to felter', () => {
  const { pensel, log, send } = lavPensel('spand');
  send('pointerdown', 1, 300, 300);
  tid += 60;
  send('pointerup', 1, 300, 300);
  tid += 40;
  send('pointerdown', 2, 500, 420);
  tid += 60;
  send('pointerup', 2, 500, 420);
  assert.strictEqual(log.spand.length, 2);
  pensel.fjern();
});

t('V1: holdes fingeren nede med spanden (300 ms), fyldes feltet én gang, 150 ms efter berøringen', () => {
  const { pensel, log, send } = lavPensel('spand');
  send('pointerdown', 1, 300, 300);
  gaa(140);
  assert.strictEqual(log.spand.length, 0, 'fyldt, før en håndflade kunne nå at afbryde');
  gaa(10);
  assert.deepStrictEqual(log.spand, [[300, 300]], 'ikke fyldt 150 ms efter berøringen');
  gaa(150);
  send('pointerup', 1, 304, 302);
  assert.strictEqual(log.spand.length, 1, 'fyldt igen ved løft');
  pensel.fjern();
});

t('V1: finger nr. 2 inden for 150 ms, og begge holdes nede: intet fyld', () => {
  const { pensel, log, send } = lavPensel('spand', false);
  send('pointerdown', 1, 300, 300);
  gaa(100);
  send('pointerdown', 2, 500, 420);
  gaa(200);
  send('pointerup', 1, 300, 300);
  send('pointerup', 2, 500, 420);
  assert.strictEqual(log.spand.length, 0, 'spanden fyldte ' + log.spand.length + ' felt(er)');
  pensel.fjern();
});

t('V1: blyant og mus fylder med spanden straks, og kun én gang', () => {
  for (const slags of ['pen', 'mouse']) {
    const { pensel, log, send } = lavPensel('spand');
    send('pointerdown', 1, 300, 300, { slags });
    assert.deepStrictEqual(log.spand, [[300, 300]], slags + ' fyldte ikke ved berøringen');
    gaa(200);
    send('pointerup', 1, 300, 300, { slags });
    assert.strictEqual(log.spand.length, 1, slags + ' fyldte to gange');
    pensel.fjern();
  }
});

t('V1: pointercancel eller fjern() inden for 150 ms: intet fyld bagefter', () => {
  const a = lavPensel('spand');
  a.send('pointerdown', 1, 300, 300);
  gaa(50);
  a.send('pointercancel', 1, 300, 300);
  gaa(300);
  assert.strictEqual(a.log.spand.length, 0, 'fyldt efter pointercancel');
  a.pensel.fjern();
  const b = lavPensel('spand');
  b.send('pointerdown', 1, 300, 300);
  b.pensel.fjern();
  gaa(300);
  assert.strictEqual(b.log.spand.length, 0, 'fyldt efter fjern()');
});

t('C7: finger nr. 2 inden for 150 ms afbryder penselstregen', () => {
  const { pensel, log, send } = lavPensel('pensel', false);
  send('pointerdown', 1, 200, 200);
  tid += 30;
  send('pointermove', 1, 220, 210);
  tid += 70;
  send('pointerdown', 2, 600, 500);
  tid += 30;
  send('pointermove', 1, 240, 220);
  send('pointerup', 1, 240, 220);
  send('pointerup', 2, 600, 500);
  assert.strictEqual(log.streger.length, 0, 'håndfladens streg blev gemt');
  pensel.fjern();
});

t('C7: finger nr. 2 efter 300 ms ændrer ikke den igangværende streg', () => {
  const { pensel, log, send } = lavPensel('pensel', false);
  const loeft = fingerStreg(send, 1, 200, 200);
  tid += 180;
  send('pointerdown', 2, 600, 500);
  loeft();
  send('pointerup', 2, 600, 500);
  assert.strictEqual(log.streger.length, 1);
  pensel.fjern();
});

t('C7: pointercancel (fx swipe fra kanten) gemmer ikke stregen', () => {
  const { pensel, log, send } = lavPensel('pensel', false);
  fingerStreg(send, 1, 200, 200);
  send('pointercancel', 1, 280, 240);
  assert.strictEqual(log.streger.length, 0, 'den afbrudte streg blev gemt');
  tid += 200;
  fingerStreg(send, 2, 300, 300)();
  assert.strictEqual(log.streger.length, 1, 'den næste streg virker ikke');
  pensel.fjern();
});

t('C7: blyanten løftet uden for lærredet låser ikke fingeren', () => {
  const { pensel, log, send } = lavPensel('pensel', true);
  send('pointerdown', 7, 200, 200, { slags: 'pen' });
  tid += 30;
  send('pointermove', 7, 260, 230, { slags: 'pen' });
  send('pointerup', 7, 900, 230, { slags: 'pen', kunVindue: true });
  tid += 1500;
  fingerStreg(send, 1, 300, 300)();
  assert.strictEqual(log.streger.length, 2, 'forventede blyantens og fingerens streg, fik ' + log.streger.length);
  pensel.fjern();
});

// L1: går løftet af en finger, der ikke tegner, tabt, må den ikke låse fingrene resten af skærmen. Lander en berøring,
// som browseren kalder den primære (ingen andre fingre er nede), glemmes de gamle fingre.
t('L1: et tabt løft af en finger, der ikke tegner, låser ikke de næste streger', () => {
  const { pensel, log, send } = lavPensel('pensel', false);
  const P = { primaer: true };
  const loeftA = fingerStreg(send, 1, 200, 200, P);
  tid += 180;
  send('pointerdown', 2, 600, 500);           // finger 2, 300 ms efter: tegner ikke, og dens løft går tabt
  loeftA();
  tid += 2000;
  fingerStreg(send, 3, 300, 300, P)();        // en streg …
  tid += 10;
  fingerStreg(send, 4, 300, 400, P)();        // … og en hurtig streg lige efter (130 ms fra ned til ned)
  for (let i = 0; i < 3; i++) { tid += 2000; fingerStreg(send, 10 + i, 200, 300 + i * 50, P)(); }
  assert.strictEqual(log.streger.length, 6, 'forventede 6 streger, fik ' + log.streger.length);
  pensel.fjern();
});

// L1 (cr-2, sec-F6, ui-F3): går løftet af den pointer, der TEGNER, tabt, gemmes dens streg, når den næste primære
// pointer af samme slags lander, og de næste streger tegnes. Før var penslen låst til næste skærm.
t('L1: et tabt løft af den finger, der tegner, gemmer stregen og låser ikke de næste streger', () => {
  const { pensel, log, send } = lavPensel('pensel', false);
  const P = { primaer: true };
  fingerStreg(send, 1, 200, 200, P);          // finger 1 tegner, og dens løft går tabt
  for (let i = 0; i < 3; i++) { tid += 2000; fingerStreg(send, 10 + i, 200, 300 + i * 50, P)(); }
  assert.strictEqual(log.streger.length, 4, 'forventede den tabte streg og 3 nye, fik ' + log.streger.length);
  assert.strictEqual(log.streger[0].pkt.length, 15, 'den tabte streg blev ikke gemt, som den blev tegnet');
  assert.strictEqual(pensel.tegner, false, 'penslen tegner stadig');
  pensel.fjern();
});

t('L1: et tabt løft af blyanten låser heller ikke de næste blyantstreger', () => {
  const { pensel, log, send } = lavPensel('pensel');
  const P = { primaer: true, slags: 'pen' };
  fingerStreg(send, 7, 200, 200, P);          // blyantens løft går tabt
  for (let i = 0; i < 3; i++) { tid += 2000; fingerStreg(send, 20 + i, 200, 300 + i * 50, P)(); }
  assert.strictEqual(log.streger.length, 4, 'forventede den tabte streg og 3 nye, fik ' + log.streger.length);
  pensel.fjern();
});

t('C7: fjern() fjerner også lytterne på vinduet', () => {
  for (const type of ['pointerup', 'pointercancel']) assert.strictEqual((vindue[type] || new Set()).size, 0, type);
});

// ui-F6: et motiv, der ikke kan hentes (uden net efter at iOS har ryddet cachen, eller en 404), giver én dansk tekst
// til den voksne med et råd, der hjælper. Filnavnet og HTTP-koden står kun i konsollen.
async function tAsync(navn, fn) {
  try { await fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}
(async () => {
  await tAsync('ui-F6: et motiv, der ikke kan hentes (uden net eller HTTP 404), giver en dansk tekst uden filnavn', async () => {
    const tilfaelde = [
      ['uden net', 'motiver/farvelaeg/test/uden-net.svg', () => Promise.reject(new TypeError('Load failed'))],
      ['HTTP 404', 'motiver/farvelaeg/test/mangler.svg', () => Promise.resolve({ ok: false, status: 404 })],
    ];
    const gemtFetch = global.fetch;
    const gemtFejl = console.error;
    try {
      for (const [navn, fil, svar] of tilfaelde) {
        const konsol = [];
        console.error = (...x) => konsol.push(x.map(String).join(' '));
        global.fetch = svar;
        let fejl = null;
        await Tegn.hentMotiv({ id: 'x', fil }).catch((e) => { fejl = e; });
        assert.ok(fejl, navn + ': ingen fejl');
        assert.strictEqual(fejl.message, 'Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.', navn);
        assert.ok(konsol.some((l) => l.includes(fil)), navn + ': filnavnet står ikke i konsollen');
      }
    } finally {
      global.fetch = gemtFetch;
      console.error = gemtFejl;
    }
  });

  // L-2: et net, der hænger, må ikke lade barnet vente for evigt. Efter 10 s gives op med samme danske tekst.
  // Løftet afventes ikke direkte: hænger det (gammel kode), skal testen blive rød, ikke stoppe i stilhed.
  const ventNet = () => new Promise((r) => setImmediate(r));
  async function hentMedUr(fil, fetchFn, AbortSignalErstatning) {
    const gemt = { fetch: global.fetch, fejl: console.error, abort: global.AbortSignal };
    const udfald = { fejl: null, svar: null };
    try {
      console.error = () => {};
      global.fetch = fetchFn;
      global.AbortSignal = AbortSignalErstatning;
      Tegn.hentMotiv({ id: 'x', fil }).then((s) => { udfald.svar = s; }, (e) => { udfald.fejl = e; });
      await ventNet();
      return { udfald, gaa: async (ms) => {
        const f = console.error;
        console.error = () => {};
        try { gaa(ms); await ventNet(); await ventNet(); } finally { console.error = f; }
      } };
    } finally {
      global.fetch = gemt.fetch;
      console.error = gemt.fejl;
      global.AbortSignal = gemt.abort;
    }
  }
  await tAsync('L-2: uden AbortSignal.timeout (ældre Safari) giver et hængende net op efter 10 s med den danske tekst', async () => {
    const r = await hentMedUr('motiver/farvelaeg/test/haenger.svg', () => new Promise(() => {}), undefined);
    await r.gaa(9999);
    assert.strictEqual(r.udfald.fejl, null, 'gav op før 10 s');
    await r.gaa(1);
    assert.ok(r.udfald.fejl, 'gav ikke op efter 10 s');
    assert.strictEqual(r.udfald.fejl.message, 'Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.');
  });
  await tAsync('L-2: et svar i tide efterlader intet ur, der senere melder en fejl', async () => {
    const foer = timere.length;
    const svar = { ok: false, status: 404 };
    const r = await hentMedUr('motiver/farvelaeg/test/i-tide.svg', () => Promise.resolve(svar), undefined);
    assert.ok(r.udfald.fejl, 'ingen fejl for HTTP 404');
    assert.strictEqual(timere.length, foer, 'uret blev ikke ryddet');
  });
  await tAsync('L-2: med AbortSignal.timeout får hentningen et signal på 10 s, og en afbrydelse giver den danske tekst', async () => {
    const signal = { navn: 'signal' };
    let ms = null;
    let valg = null;
    const r = await hentMedUr('motiver/farvelaeg/test/afbrudt.svg', (fil, v) => {
      valg = v;
      return Promise.reject(new Error('The operation timed out.'));
    }, { timeout: (x) => { ms = x; return signal; } });
    assert.strictEqual(ms, 10000, 'timeout');
    assert.ok(valg && valg.signal === signal, 'fetch fik ikke signalet');
    assert.ok(r.udfald.fejl, 'ingen fejl');
    assert.strictEqual(r.udfald.fejl.message, 'Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.');
  });
  // L-a (review 01-12): uret og den danske tekst gælder også kroppen. Headers kan komme, mens kroppen går i stå på et
  // svagt wifi; uden ur (ældre Safari) stod farvelæg så tom for evigt, og med AbortSignal viste ⚠ «TimeoutError».
  await tAsync('L-a: uden AbortSignal.timeout giver en krop, der hænger efter headers, op efter 10 s med den danske tekst', async () => {
    const r = await hentMedUr('motiver/farvelaeg/test/krop-haenger.svg',
      () => Promise.resolve({ ok: true, status: 200, text: () => new Promise(() => {}) }), undefined);
    await r.gaa(9999);
    assert.strictEqual(r.udfald.fejl, null, 'gav op før 10 s');
    await r.gaa(1);
    assert.ok(r.udfald.fejl, 'gav ikke op efter 10 s');
    assert.strictEqual(r.udfald.fejl.message, 'Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.');
  });
  await tAsync('L-a: med AbortSignal.timeout giver en afbrudt krop den danske tekst, ikke «TimeoutError»', async () => {
    const afbrudt = Object.assign(new Error('The operation timed out.'), { name: 'TimeoutError' });
    const r = await hentMedUr('motiver/farvelaeg/test/krop-afbrudt.svg',
      () => Promise.resolve({ ok: true, status: 200, text: () => Promise.reject(afbrudt) }), { timeout: () => ({}) });
    await ventNet();
    assert.ok(r.udfald.fejl, 'ingen fejl');
    assert.strictEqual(r.udfald.fejl.message, 'Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.');
  });
  console.log((process.exitCode ? '✗' : '✓') + ' test-tegn: ' + ok + ' ok');
})();
