// Røgtest i WebKit (Playwright) i iPad-landskab (1180×820) og telefon (390×844): vælg tema → forside → tema →
// tegning → farvelæg (spand, pensel, fortryd, viskelæder, autosave) → ✓ → Mine tegninger → genindlæs (gemt?).
// Plus enkelttjek for fundene fra reviewet 19-11 (c1, c3, c5) i iPad-størrelse og fra UI-reviewet 19-11 og 26-11 (ui1–ui4),
// og «Tegn med mig» (laer-ipad, laer-telefon, laer-moerk: iPad i mørkt tema og på papir, laer-langs: telefon på langs,
// laer-bevaegelse: uden «reducer bevægelse», laer-dobbelttryk: et dobbelttryk på Næste i sidste trin) og farvelæg på
// en telefon på langs (farvelaeg-lav), med skærmbilleder af hvert trin.
// Kør gennem låsen (én browser ad gangen på pc'en):
//   NODE_PATH=C:/Users/Jimmy/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules \
//     bash ~/.claude/tung-koersel.sh "tegnevaerk: e2e" node test/test-e2e.js http://localhost:8090 test-resultater [tjek …]
// Uden [tjek …] køres alle; ellers kun de nævnte (fx «c1 c5» eller «roeg-ipad»).
'use strict';
const path = require('path');
const fs = require('fs');
const { webkit } = require('playwright');

const BASE = (process.argv[2] || 'http://localhost:8090').replace(/\/$/, '');
const UD = path.resolve(process.argv[3] || 'test-resultater');
const STØRRELSER = [
  { navn: 'ipad', width: 1180, height: 820 },
  { navn: 'telefon', width: 390, height: 844 },
  { navn: 'langs', width: 844, height: 390 },       // telefon på langs (kun «Tegn med mig»)
];
const TIMEOUT = 15000;

function tjek(betingelse, besked) { if (!betingelse) throw new Error(besked); }

// Et punkt midt i et felt, hvor feltet selv er det øverste felt (ikke dækket af et andet).
async function frittFelt(page) {
  return page.evaluate(() => {
    const fyld = document.querySelector('.lag-fyld');
    const felter = [...fyld.querySelectorAll('[data-felt]')]
      .map((n) => ({ n, r: n.getBoundingClientRect() }))
      .sort((a, b) => b.r.width * b.r.height - a.r.width * a.r.height);
    for (const { n, r } of felter) {
      for (const [fx, fy] of [[0.5, 0.5], [0.4, 0.6], [0.6, 0.4], [0.5, 0.3], [0.5, 0.7]]) {
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        const top = document.elementsFromPoint(x, y).find((e) => fyld.contains(e) && e.closest('[data-felt]'));
        if (top && top.closest('[data-felt]') === n) return { id: n.getAttribute('data-felt'), x, y };
      }
    }
    return null;
  });
}
const feltFarve = (page, id) => page.evaluate((i) =>
  document.querySelector('.lag-fyld [data-felt="' + CSS.escape(i) + '"]').getAttribute('fill'), id);
const gemte = (page) => page.evaluate(() => Gem.alle());

// Versionsmærket ligger fast nederst til højre på forsiden: det må ikke dække en dør (heller ikke dørens skygge, 8 px).
async function versionsmaerkeFrit(page, hvor) {
  const daekket = await page.evaluate(() => {
    const v = document.querySelector('.version').getBoundingClientRect();
    return [...document.querySelectorAll('.doer')].filter((d) => {
      const r = d.getBoundingClientRect();
      return r.left < v.right && r.right > v.left && r.top < v.bottom && r.bottom + 8 > v.top;
    }).map((d) => d.getAttribute('aria-label'));
  });
  tjek(!daekket.length, hvor + ': versionsmærket dækker døren ' + daekket.join(', '));
}

async function koer(browser, st) {
  const context = await browser.newContext({ viewport: { width: st.width, height: st.height }, hasTouch: true });
  const page = await context.newPage();
  const fejl = [];
  page.on('pageerror', (e) => fejl.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') fejl.push('console: ' + m.text()); });
  page.setDefaultTimeout(TIMEOUT);
  // Playwright-WebKit lægger et stylesheet ind ved hvert skærmbillede, som CSP'en (rigtigt nok) afviser: én falsk
  // CSP-fejl pr. billede. Den tåles derfor højst én gang pr. billede — flere betyder en rigtig fejl.
  let billeder = 0;
  const billede = (n) => { billeder++; return page.screenshot({ path: path.join(UD, st.navn + '-' + n + '.png') }); };
  const CSP_BILLEDE = 'console: Refused to apply a stylesheet because its hash, its nonce, or \'unsafe-inline\'';

  await page.goto(BASE + '/');
  // 1) første gang: vælg dit tema
  await page.waitForSelector('body[data-skaerm="eget-tema"] .store-kort .flise .mini');
  await billede('1-eget-tema');
  await page.click('.store-kort .flise >> nth=0');
  // 2) forside
  await page.waitForSelector('body[data-skaerm="forside"] .stort.start');
  tjek((await page.textContent('.version')).trim() === (await page.evaluate(() => self.VERSION)), 'versionsnummer vises ikke');
  await versionsmaerkeFrit(page, st.navn);
  await billede('2-forside');
  await page.click('.stort.start');
  // 3) temaer → 4) tegninger
  await page.waitForSelector('body[data-skaerm="temaer"] .gitter .flise .mini');
  await page.click('.gitter .flise >> nth=0');
  await page.waitForSelector('body[data-skaerm="tegninger"] .gitter .flise .mini');
  await page.waitForFunction(() => document.querySelectorAll('.gitter .flise .mini').length ===
    document.querySelectorAll('.gitter .flise:not(.gave)').length);
  await billede('3-tegninger');
  await page.click('.gitter .flise >> nth=0');
  // 5) farvelæg
  await page.waitForSelector('body[data-skaerm="farvelaeg"] .papir .lag-fyld [data-felt]');
  await page.waitForTimeout(200);
  const felt = await frittFelt(page);
  tjek(felt, 'fandt intet felt at fylde');
  await page.mouse.click(felt.x, felt.y);                                     // spand (standard)
  const fyldt = await feltFarve(page, felt.id);
  tjek(fyldt && fyldt !== '#ffffff', 'spanden fyldte ikke feltet (' + fyldt + ')');

  await page.click('[aria-label="Pensel"]');
  const p = await page.locator('.papir').boundingBox();
  await page.mouse.move(p.x + p.width * 0.2, p.y + p.height * 0.2);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(p.x + p.width * (0.2 + i * 0.05), p.y + p.height * (0.2 + i * 0.03));
  await page.mouse.up();
  await page.waitForTimeout(1200);                                            // autosave efter 0,8 s
  let rec = (await gemte(page))[0];
  tjek(rec && Object.keys(rec.felter).length === 1 && rec.streger.length === 1,
    'autosave: forventede 1 felt og 1 streg, fik ' + JSON.stringify(rec && { f: rec.felter, s: rec.streger.length }));
  await billede('4-farvelaeg');

  await page.click('[aria-label="Fortryd"]');                                 // fjerner stregen
  await page.click('[aria-label="Viskelæder"]');
  await page.mouse.click(felt.x, felt.y);                                     // visk-tryk nulstiller feltet
  tjek((await feltFarve(page, felt.id)) === '#ffffff', 'viskelæderet nulstillede ikke feltet');
  await page.click('[aria-label="Fortryd"]');                                 // feltet kommer igen
  tjek((await feltFarve(page, felt.id)) === fyldt, 'fortryd gav ikke feltets farve tilbage');
  await page.waitForTimeout(1200);
  rec = (await gemte(page))[0];
  tjek(rec.streger.length === 0 && rec.felter[felt.id] === fyldt, 'fortryd blev ikke gemt');

  // 6) færdig → Mine tegninger
  await page.click('[aria-label="Færdig"]');
  await page.waitForSelector('body[data-skaerm="galleri"] .gitter .flise.ny');
  await page.waitForTimeout(300);
  await billede('5-galleri');
  rec = (await gemte(page))[0];
  tjek(rec.faerdig === true, 'tegningen blev ikke markeret færdig');

  // 7) genindlæs: tegningen er der stadig
  await page.reload();
  await page.waitForSelector('body[data-skaerm="forside"] .antal');
  await page.waitForFunction(() => document.querySelector('.antal').textContent === '1');
  tjek(await page.isHidden('#advarsel'), 'advarslen vises: ' + await page.getAttribute('#advarsel', 'title'));
  const cspBilleder = fejl.filter((f) => f.startsWith(CSP_BILLEDE));
  const rigtige = fejl.filter((f) => !f.startsWith(CSP_BILLEDE));
  if (cspBilleder.length > billeder) rigtige.push(cspBilleder.length + ' CSP-fejl, men kun ' + billeder + ' skærmbilleder');
  tjek(!rigtige.length, 'fejl i siden:\n  ' + rigtige.join('\n  '));
  await context.close();
}

// ---------- enkelttjek for fundene fra reviewet (iPad-størrelse, hver i sin egen friske kontekst) ----------
async function nyKontekst(browser, foerSiden, st) {
  const context = await browser.newContext({ viewport: st || { width: 1180, height: 820 }, hasTouch: true });
  if (foerSiden) await context.addInitScript(foerSiden);
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  return { context, page };
}
// IndexedDB kan ikke åbnes (privat browsing, «Bloker alle cookies»): appen gemmer i hukommelsen og viser ⚠ ved opstart.
function idbLukket() {
  IDBFactory.prototype.open = function () { throw new DOMException('The operation is insecure.', 'SecurityError'); };
}

// C1: kan IndexedDB ikke åbnes (privat browsing, «Bloker alle cookies»), skal ⚠ vises straks ved opstart.
async function c1IndexedDbLukket(browser) {
  const { context, page } = await nyKontekst(browser, idbLukket);
  await page.goto(BASE + '/');
  await page.waitForSelector('body[data-skaerm="eget-tema"]');
  await page.waitForSelector('#advarsel:not([hidden])', { timeout: 5000 })
    .catch(() => { throw new Error('⚠ vises ikke, selvom tegningerne ikke kan gemmes'); });
  const titel = await page.getAttribute('#advarsel', 'title');
  tjek(/gemmes/.test(titel || ''), 'advarslen forklarer ikke fejlen: ' + titel);
  await context.close();
}

// Fra første start til farvelæg-skærmen med det første motiv. Returnerer et frit felt at fylde.
async function tilFarvelaeg(page) {
  await page.goto(BASE + '/');
  await page.click('body[data-skaerm="eget-tema"] .store-kort .flise >> nth=0');
  await page.click('body[data-skaerm="forside"] .stort.start');
  await page.click('body[data-skaerm="temaer"] .gitter .flise >> nth=0');
  await page.click('body[data-skaerm="tegninger"] .gitter .flise >> nth=0');
  await page.waitForSelector('body[data-skaerm="farvelaeg"] .papir .lag-fyld [data-felt]');
  await page.waitForTimeout(200);
  const felt = await frittFelt(page);
  tjek(felt, 'fandt intet felt at fylde');
  return felt;
}
const skaerm = (page) => page.getAttribute('body', 'data-skaerm');
// window.__fuldtLager = true får IDBObjectStore.put til at kaste QuotaExceededError (som et fuldt lager).
function fuldtLager(fraStart) {
  const put = IDBObjectStore.prototype.put;
  window.__fuldtLager = fraStart;
  IDBObjectStore.prototype.put = function (...a) {
    if (window.__fuldtLager) throw new DOMException('Der er ikke mere plads.', 'QuotaExceededError');
    return put.apply(this, a);
  };
}

// C5: et fejlet gem må ikke fejres; et tryk på ⚠ viser forklaringen; Hjem lige efter ✓ må ikke trækkes tilbage.
// Tre uafhængige dele, hver i sin egen kontekst; alle fejl samles.
async function c5FejlOgFest(browser) {
  const fund = [];
  const del = async (navn, foerSiden, arg, fn) => {
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true });
    if (foerSiden) await context.addInitScript(foerSiden, arg);
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT);
    try { await fn(page); } catch (e) { fund.push(navn + ': ' + e.message); }
    await context.close();
  };
  await del('✓ ved fuldt lager', fuldtLager, true, async (page) => {
    const felt = await tilFarvelaeg(page);
    await page.mouse.click(felt.x, felt.y);
    await page.click('[aria-label="Færdig"]');
    await page.waitForSelector('#advarsel:not([hidden])', { timeout: 5000 })
      .catch(() => { throw new Error('⚠ vises ikke'); });
    await page.waitForTimeout(1700);                                      // efter festens timer på 1,4 s
    tjek(!(await page.$('.fest')), 'konfetti, selvom tegningen ikke blev gemt');
    tjek((await skaerm(page)) === 'farvelaeg', 'forlod tegningen, selvom den ikke blev gemt (' + await skaerm(page) + ')');
  });
  await del('tryk på ⚠', fuldtLager, true, async (page) => {
    const felt = await tilFarvelaeg(page);
    await page.mouse.click(felt.x, felt.y);
    await page.waitForSelector('#advarsel:not([hidden])', { timeout: 5000 })   // autosave efter 0,8 s fejler
      .catch(() => { throw new Error('⚠ vises ikke'); });
    await page.click('#advarsel');
    await page.waitForSelector('#fejltekst:not([hidden])', { timeout: 3000 })
      .catch(() => { throw new Error('et tryk på ⚠ viser ikke forklaringen'); });
    const tekst = await page.textContent('#fejltekst');
    tjek(/plads/.test(tekst), 'forklaringen nævner ikke pladsen: ' + tekst);
    await page.click('#advarsel');
    tjek(await page.isHidden('#fejltekst'), 'et nyt tryk på ⚠ skjuler ikke forklaringen');
  });
  await del('Hjem lige efter ✓', null, null, async (page) => {
    const felt = await tilFarvelaeg(page);
    await page.mouse.click(felt.x, felt.y);
    await page.click('[aria-label="Færdig"]');
    await page.waitForSelector('.fest');
    await page.click('[aria-label="Hjem"]');
    await page.waitForSelector('body[data-skaerm="forside"]');
    await page.waitForTimeout(1700);
    tjek((await skaerm(page)) === 'forside', 'trukket tilbage til ' + await skaerm(page) + ' efter Hjem');
  });
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// C3: en ny udgave er klar (controllerchange), og barnet trykker Hjem lige efter at have fyldt et felt (før autosave
// efter 0,8 s). Appen genindlæser, men først når feltet er gemt.
async function c3GenindlaesEfterGem(browser) {
  const { context, page } = await nyKontekst(browser);
  const felt = await tilFarvelaeg(page);
  tjek(await page.evaluate(() => 'serviceWorker' in navigator), 'browseren har ingen service worker');
  // To gange: den første kan blive taget for appens egen første installation.
  await page.evaluate(() => {
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  });
  await page.mouse.click(felt.x, felt.y);
  const farve = await feltFarve(page, felt.id);
  await Promise.all([page.waitForEvent('load'), page.click('[aria-label="Hjem"]')]);
  await page.waitForSelector('body[data-skaerm="forside"]');
  const rec = (await gemte(page))[0];
  tjek(rec && rec.felter[felt.id] === farve, 'feltet gik tabt ved genindlæsningen (gemt: ' +
    JSON.stringify(rec ? rec.felter : null) + ')');
  await context.close();
}

// ---------- enkelttjek for UI-reviewet 19-11 (⚠ og boblen med forklaringen) ----------
// Rektanglerne for ⚠, den åbne boble og papiret, og hvilke knapper ⚠ og boblen ligger over.
async function daekker(page) {
  return page.evaluate(() => {
    const R = (e) => { const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom }; };
    const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const tekst = document.getElementById('fejltekst');
    const adv = R(document.getElementById('advarsel'));
    const boble = tekst.hidden ? null : R(tekst);
    const knapper = [...document.querySelectorAll('#app .knap')].map((k) => ({ navn: k.getAttribute('aria-label'), r: R(k) }));
    const papir = document.querySelector('.papir');
    return {
      adv, boble, papir: papir ? R(papir) : null,
      underAdv: knapper.filter((k) => over(adv, k.r)).map((k) => k.navn),
      underBoble: boble ? knapper.filter((k) => over(boble, k.r)).map((k) => k.navn) : [],
    };
  });
}
// Farvelæg-skærmen i størrelsen w×h med ⚠ fremme (IndexedDB lukket). Returnerer { context, page, felt }.
async function farvelaegMedAdvarsel(browser, w, h) {
  const { context, page } = await nyKontekst(browser, idbLukket, { width: w, height: h });
  const felt = await tilFarvelaeg(page);
  await page.waitForSelector('#advarsel:not([hidden])');
  return { context, page, felt };
}

// UI-review 1: på telefonen (højkant) må ⚠ ikke ligge over en knap, og den åbne boble må ikke dække en knap.
async function ui1Telefon(browser) {
  const fund = [];
  for (const [w, h] of [[390, 844], [360, 740]]) {
    const { context, page } = await farvelaegMedAdvarsel(browser, w, h);
    let d = await daekker(page);
    if (d.underAdv.length) fund.push(w + '×' + h + ': ⚠ ligger over ' + d.underAdv.join(', '));
    await page.click('#advarsel');
    d = await daekker(page);
    if (!d.boble) fund.push(w + '×' + h + ': boblen åbnede ikke');
    else if (d.underBoble.length) fund.push(w + '×' + h + ': boblen dækker ' + d.underBoble.join(', '));
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// UI-review 2: et tryk uden for boblen lukker den og gør ikke andet (fylder ikke, vælger ingen farve); næste tryk virker.
async function ui2BobleLukker(browser) {
  const { context, page, felt } = await farvelaegMedAdvarsel(browser, 1180, 820);
  const hvid = await feltFarve(page, felt.id);
  const aabn = async () => {
    await page.click('#advarsel');
    await page.waitForSelector('#fejltekst:not([hidden])', { timeout: 3000 });
  };
  const lukket = async (hvad) => {
    tjek(await page.isHidden('#fejltekst'), 'boblen lukkede ikke ved ' + hvad);
    tjek((await page.getAttribute('#advarsel', 'aria-expanded')) === 'false', 'aria-expanded er ikke false efter ' + hvad);
  };
  await aabn();
  await page.mouse.click(felt.x, felt.y);
  await lukket('et tryk på papiret');
  await page.waitForTimeout(300);
  tjek((await feltFarve(page, felt.id)) === hvid, 'trykket, der lukkede boblen, fyldte også feltet');
  await aabn();
  const farve = page.locator('.farver .knap >> nth=3');
  const b = await farve.boundingBox();
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  await lukket('et tryk på en farve');
  tjek((await farve.getAttribute('aria-pressed')) === 'false', 'trykket, der lukkede boblen, valgte også farven');
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  tjek((await farve.getAttribute('aria-pressed')) === 'true', 'farven kan ikke vælges, efter at boblen er lukket');
  await page.mouse.click(felt.x, felt.y);
  tjek((await feltFarve(page, felt.id)) !== hvid, 'spanden fylder ikke, efter at boblen er lukket');
  await context.close();
}

// UI-review 3: på iPad i landskab ligger den åbne boble til venstre for ⚠ (ved siden af, ikke under) over papiret og
// dækker ingen knap, heller ikke farverne.
async function ui3BobleLandskab(browser) {
  const fund = [];
  for (const [w, h] of [[1180, 820], [1080, 810], [1133, 744]]) {
    const { context, page } = await farvelaegMedAdvarsel(browser, w, h);
    await page.click('#advarsel');
    const d = await daekker(page);
    const st = w + '×' + h + ': ';
    if (!d.boble) fund.push(st + 'boblen åbnede ikke');
    else {
      if (d.boble.right > d.adv.left || d.boble.top >= d.adv.bottom) fund.push(st + 'boblen ligger ikke til venstre for ⚠');
      if (d.boble.left < d.papir.left || d.boble.right > d.papir.right + 1) fund.push(st + 'boblen ligger ikke over papiret');
      if (d.underBoble.length) fund.push(st + 'boblen dækker ' + d.underBoble.join(', '));
    }
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// UI-review 3c (M1): når ⚠ kommer (og går igen efter et gem, der lykkes), må intet på farvelæg-skærmen flytte sig,
// for barnet kan være på vej til en knap. Målt før og efter ⚠ i telefonens smalle størrelser og på iPad.
async function ui4AdvarselFlytterIntet(browser) {
  const fund = [];
  const placeringer = (page) => page.evaluate(() =>
    [...document.querySelectorAll('#app .knap, #app .papir')].map((e) => {
      const r = e.getBoundingClientRect();
      return (e.getAttribute('aria-label') || e.className) + '@' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' +
        Math.round(r.width) + '×' + Math.round(r.height);
    }));
  for (const [w, h] of [[360, 740], [375, 667], [390, 844], [1180, 820]]) {
    const { context, page } = await nyKontekst(browser, null, { width: w, height: h });
    await tilFarvelaeg(page);
    tjek(await page.isHidden('#advarsel'), w + '×' + h + ': ⚠ vises allerede før fejlen');
    const foer = await placeringer(page);
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { error: new Error('test af ⚠'), message: 'test af ⚠' })));
    await page.waitForSelector('#advarsel:not([hidden])', { timeout: 3000 });
    await page.waitForTimeout(100);
    const efter = await placeringer(page);
    const flyttet = foer.filter((p, i) => p !== efter[i]);
    if (flyttet.length || foer.length !== efter.length) {
      fund.push(w + '×' + h + ': ' + flyttet.length + ' af ' + foer.length + ' flytter sig, fx ' + flyttet.slice(0, 2).join(' | ') +
        ' → ' + efter.filter((p) => !foer.includes(p)).slice(0, 2).join(' | '));
    }
    const d = await daekker(page);
    if (d.underAdv.length) fund.push(w + '×' + h + ': ⚠ ligger over ' + d.underAdv.join(', '));
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// HØJ (review 01-12): farvelæg på en telefon på langs. Alle værktøjer (også Hjem og ✓) og alle farver kan ses uden
// rulning: ingen søjle ruller, hver knap er mindst 52 px og ligger på skærmen, og søjlens kant skærer hverken
// fokusringen (5 + 4 px) eller ringen om den valgte farve af. ⚠ ligger ikke over en knap, og den åbne boble dækker
// ingen knap.
async function farvelaegLav(browser) {
  const fund = [];
  for (const [w, h] of [[844, 390], [667, 375], [640, 360]]) {
    const { context, page } = await nyKontekst(browser, null, { width: w, height: h });
    const st = w + '×' + h + ': ';
    await tilFarvelaeg(page);
    const r = await page.evaluate(() => {
      const RING = 9;
      const ud = [];
      let antal = 0;
      for (const sel of ['.vaerktoejer', '.farver']) {
        const s = document.querySelector(sel);
        if (s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1) {
          ud.push(sel + ' ruller (' + s.scrollWidth + '×' + s.scrollHeight + ' i ' + s.clientWidth + '×' + s.clientHeight + ')');
        }
        const k = s.getBoundingClientRect();
        for (const b of s.querySelectorAll('.knap')) {
          antal++;
          const r = b.getBoundingClientRect();
          const navn = b.getAttribute('aria-label') + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + '@' +
            Math.round(r.left) + ',' + Math.round(r.top);
          if (r.width < 52 || r.height < 52) ud.push(navn + ' er under 52 px');
          if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) ud.push(navn + ' er uden for skærmen');
          else if (r.left - RING < k.left || r.right + RING > k.right || r.top - RING < k.top || r.bottom + RING > k.bottom) {
            ud.push(navn + ': søjlens kant skærer ringen af');
          }
        }
      }
      if (document.documentElement.scrollHeight > innerHeight + 1) ud.push('siden ruller');
      return { ud, antal };
    });
    if (r.antal !== 21) fund.push(st + 'forventede 9 værktøjer og 12 farver, fandt ' + r.antal + ' knapper');
    for (const f of r.ud) fund.push(st + f);
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { error: new Error('test af ⚠'), message: 'test af ⚠' })));
    await page.waitForSelector('#advarsel:not([hidden])', { timeout: 3000 });
    let d = await daekker(page);
    if (d.underAdv.length) fund.push(st + '⚠ ligger over ' + d.underAdv.join(', '));
    await page.click('#advarsel');
    d = await daekker(page);
    if (!d.boble) fund.push(st + 'boblen åbnede ikke');
    else if (d.underBoble.length) fund.push(st + 'boblen dækker ' + d.underBoble.join(', '));
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// ---------- «Tegn med mig» (stadie 1) ----------
// Skærmen passer i vinduet (ingen rulning), hver synlig knap er en stor trykflade (≥ 52 px), og barnet kan nå hver
// knap: den ligger inden for skærmen, eller i en rulleflade, der kan rulles hen til den. En knap over toppen af en
// rulleflade kan aldrig nås (U1); en knap under skærmens kant er skåret af (U2).
async function layoutTjek(page, hvor) {
  const r = await page.evaluate(() => {
    const knapper = [...document.querySelectorAll('#app .knap')].map((k) => ({ k, r: k.getBoundingClientRect() }))
      .filter(({ r: b }) => b.width && b.height);
    const rulleflade = (k) => {
      for (let e = k.parentElement; e && e.id !== 'app'; e = e.parentElement) {
        if (/(auto|scroll)/.test(getComputedStyle(e).overflowY)) return e;
      }
      return null;
    };
    const udenfor = knapper.filter(({ k, r: b }) => {
      const rul = rulleflade(k);
      if (rul) return b.top < rul.getBoundingClientRect().top - rul.scrollTop - 1;
      return b.top < -1 || b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1;
    });
    const navn = ({ k, r: b }) => k.getAttribute('aria-label') + ' ' + Math.round(b.width) + '×' + Math.round(b.height) +
      '@' + Math.round(b.left) + ',' + Math.round(b.top);
    return {
      w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight,
      vw: innerWidth, vh: innerHeight,
      smaa: knapper.filter(({ r: b }) => b.width < 52 || b.height < 52).map(navn),
      udenfor: udenfor.map(navn),
    };
  });
  tjek(r.w <= r.vw, hvor + ': siden er bredere end skærmen (' + r.w + ' > ' + r.vw + ')');
  tjek(r.h <= r.vh + 1, hvor + ': siden ruller (' + r.h + ' > ' + r.vh + ')');
  tjek(!r.smaa.length, hvor + ': for små knapper: ' + r.smaa.join(', '));
  tjek(!r.udenfor.length, hvor + ': knapper, barnet ikke kan nå: ' + r.udenfor.join(', '));
}
// Tegner en lektions-streg (enheder 0–1000 × 0–800) med musen på tavlen.
async function tegnMedMus(page, tavle, punkter) {
  const til = ([x, y]) => [tavle.x + x / 1000 * tavle.width, tavle.y + y / 800 * tavle.height];
  const [x0, y0] = til(punkter[0]);
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  for (const q of punkter.slice(1)) { const [x, y] = til(q); await page.mouse.move(x, y, { steps: 2 }); }
  await page.mouse.up();
}
// Vælg dino → Tegn med mig → Lille dino → papir eller iPad → følg trinene (på iPad: tegn hvert trin med musen) →
// farv (spanden fylder inden for barnets streger) → Færdig → vis frem → Mine tegninger → genindlæs (gemt?).
async function laerFlow(browser, st, { moerk, paaPapir }) {
  const context = await browser.newContext({ viewport: { width: st.width, height: st.height }, hasTouch: true,
    reducedMotion: 'reduce', colorScheme: moerk ? 'dark' : 'light' });
  const page = await context.newPage();
  const fejl = [];
  page.on('pageerror', (e) => fejl.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') fejl.push('console: ' + m.text()); });
  page.setDefaultTimeout(TIMEOUT);
  let billeder = 0;
  const navn = 'laer-' + st.navn + (moerk ? '-moerk' : '');
  const billede = (n) => { billeder++; return page.screenshot({ path: path.join(UD, navn + '-' + n + '.png') }); };
  const CSP_BILLEDE = 'console: Refused to apply a stylesheet because its hash, its nonce, or \'unsafe-inline\'';
  const vent = (s) => page.waitForSelector('body[data-skaerm="' + s + '"]');
  // Alle billeder på skærmen er hentet (ved første start henter service workeren hele appen, så de kan komme sent).
  const billederKlar = () => page.waitForFunction(() =>
    [...document.querySelectorAll('#app img')].every((i) => i.complete && i.naturalWidth > 0));

  await page.goto(BASE + '/');
  await page.waitForSelector('body[data-skaerm="eget-tema"] .store-kort .laerer-kort img');
  await page.click('.laerer-kort.dino');
  await vent('forside');
  await billederKlar();
  await billede('1-forside');
  await layoutTjek(page, 'forside');
  await versionsmaerkeFrit(page, navn);
  // Fokusringen (tastaturcoveret) er tyk og står ud fra himlen: blæk på den lyse himmel, gul på den mørke.
  let ring = null;
  for (let n = 0; n < 6 && !(ring && ring.knap); n++) {
    await page.keyboard.press('Tab');
    ring = await page.evaluate(() => {
      const e = document.activeElement;
      const c = getComputedStyle(e);
      return { knap: e.classList.contains('knap'), navn: e.getAttribute('aria-label'), w: c.outlineWidth, stil: c.outlineStyle, farve: c.outlineColor };
    });
  }
  tjek(ring.knap && ring.stil === 'solid' && parseFloat(ring.w) >= 5 &&
    ring.farve === (moerk ? 'rgb(255, 212, 59)' : 'rgb(43, 33, 24)'), 'fokusringen er tynd eller uden kontrast: ' + JSON.stringify(ring));
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);       // appen er gemt til brug uden net
  await page.click('[aria-label="Tegn med mig"]');
  await vent('lektioner');
  await page.waitForFunction(() => document.querySelectorAll('.lektion-kort img').length === self.LEKTIONER.length);
  await billederKlar();
  await billede('2-lektioner');
  await layoutTjek(page, 'lektioner');
  await page.click('[aria-label="Lille dino"]');
  await vent('valg');
  await layoutTjek(page, 'valg');
  // U3: begge valgkort har kortets runde hjørner (farvelægningens generelle .papir må ikke ramme papir-kortet)
  const hjoerner = await page.$$eval('.valgkort', (k) => k.map((e) => getComputedStyle(e).borderTopLeftRadius));
  tjek(hjoerner.length === 2 && hjoerner.every((r) => r === '34px'), 'valgkortenes hjørner er ikke ens: ' + hjoerner.join(', '));
  if (st.navn !== 'ipad') await billede('3-valg');
  await page.click(paaPapir ? '[aria-label="Tegn på papir"]' : '[aria-label="Tegn på iPad"]');
  await vent('lektion');
  const lek = await page.evaluate(() => self.LEKTIONER.find((l) => l.id === 'lille-dino'));
  let streger = 0;
  for (let i = 0; i < lek.trin.length; i++) {
    const t = lek.trin[i];
    await page.waitForFunction((n) => document.querySelectorAll('.prikker i.nu').length === 1 &&
      [...document.querySelectorAll('.prikker i')].findIndex((x) => x.classList.contains('nu')) === n, i);
    await billederKlar();
    if (i === 0) {
      await billede('4-lektion-trin1');
      await layoutTjek(page, 'lektion');
      // Startprikken og stregen kan ses på alle tavler (på telefonen var de ca. 11 px og 4 px)
      const g = await page.evaluate(() => {
        const k = document.querySelector('.guide').getBoundingClientRect().width / 1000;
        const prik = document.querySelector('.guide .startprik').getBoundingClientRect();
        const streg = parseFloat(getComputedStyle(document.querySelector('.guide .nu path')).strokeWidth) * k;
        return { prik: Math.round(Math.min(prik.width, prik.height)), streg: Math.round(streg * 10) / 10 };
      });
      tjek(g.prik >= 18 && g.streg >= 5, 'guiden er for lille: startprik ' + g.prik + ' px, streg ' + g.streg + ' px');
    }
    if (!paaPapir) {
      const tavle = await page.locator('.tavle').boundingBox();
      for (const s of t.streger) { await tegnMedMus(page, tavle, s.z ? s.p.concat([s.p[0]]) : s.p); streger++; }
      for (const [cx, cy, r] of t.cirkler) {
        const ring = Array.from({ length: 9 }, (_, k) => [cx + r * 0.6 * Math.cos(k * Math.PI / 4), cy + r * 0.6 * Math.sin(k * Math.PI / 4)]);
        await tegnMedMus(page, tavle, ring);
        streger++;
      }
    }
    if (i === 4) await billede('5-lektion-trin5');
    await page.click('[aria-label="Næste"]');
  }
  if (!paaPapir) {
    await vent('farv');
    await layoutTjek(page, 'farv');
    const tavle = await page.locator('.tavle').boundingBox();
    const tryk = async (farve, [x, y]) => {
      await page.click('[data-farve="' + farve + '"]');
      await page.mouse.click(tavle.x + x / 1000 * tavle.width, tavle.y + y / 800 * tavle.height);
    };
    for (const [x, y, f] of lek.maal.froe) await tryk(f, [x, y]);
    for (const q of [[650, 420], [380, 700], [580, 690], [300, 520]]) await tryk(lek.maal.inde, q);
    await page.waitForTimeout(1200);                                          // autosave efter 0,8 s
    await billede('6-farv');
    await page.click('[aria-label="Færdig"]');
  }
  await vent('vis');
  await page.waitForTimeout(400);
  await billederKlar();
  await billede(paaPapir ? '6-vis-papir' : '7-vis');
  await layoutTjek(page, 'vis');
  const gemt = (await gemte(page)).filter((r) => r.slags === 'trin');
  if (paaPapir) {
    tjek(gemt.length === 0, 'på papir blev der gemt en tegning');
  } else {
    tjek(gemt.length === 1, 'forventede 1 lektionstegning, fik ' + gemt.length);
    const r = gemt[0];
    tjek(r.motiv === 'lille-dino' && r.faerdig === true, 'lektionstegningen er ikke gemt som færdig: ' + JSON.stringify({ m: r.motiv, f: r.faerdig }));
    tjek(r.streger.length === streger, 'forventede ' + streger + ' streger, fik ' + r.streger.length);
    tjek(Object.keys(r.felter).length >= 4, 'for få farvede felter: ' + Object.keys(r.felter).length);
    await page.click('[aria-label="Mine tegninger"]');
    await page.waitForSelector('body[data-skaerm="galleri"] .vaeg .gitter .flise.ny .mini img');
    await page.waitForFunction(() => { const i = document.querySelector('.flise.ny .mini img'); return i.complete && i.naturalWidth; });
    await page.waitForTimeout(800);
    await billede('8-galleri');
    await page.reload();
    await vent('forside');
    await page.waitForFunction(() => document.querySelector('.antal').textContent === '1');
    await page.waitForFunction(() => { const i = document.querySelector('.vaeg-mini .mini img'); return i && i.complete && i.naturalWidth; });
    await billede('9-forside-med-tegning');
    // En færdig lektionstegning åbnes fra Mine tegninger direkte i vis frem
    await page.click('[aria-label="Mine tegninger"]');
    await page.click('.vaeg .gitter .flise >> nth=0');
    await vent('vis');
  }
  tjek(await page.isHidden('#advarsel'), 'advarslen vises: ' + await page.getAttribute('#advarsel', 'title'));
  const cspBilleder = fejl.filter((f) => f.startsWith(CSP_BILLEDE));
  const rigtige = fejl.filter((f) => !f.startsWith(CSP_BILLEDE));
  if (cspBilleder.length > billeder) rigtige.push(cspBilleder.length + ' CSP-fejl, men kun ' + billeder + ' skærmbilleder');
  tjek(!rigtige.length, 'fejl i siden:\n  ' + rigtige.join('\n  '));
  await context.close();
}

// M3: de andre «Tegn med mig»-tjek kører med «reducer bevægelse». Her uden: stregen tegner sig selv (dash-offset midt
// mellem start og slut, og spidsen følger stregen), og filmen i Vis frem spiller (der kommer flere mørke streger på
// lærredet undervejs). På papir, så der ikke skal tegnes.
async function laerBevaegelse(browser) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, reducedMotion: 'no-preference' });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  const fejl = [];
  page.on('pageerror', (e) => fejl.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') fejl.push('console: ' + m.text()); });
  await page.goto(BASE + '/');
  await page.click('body[data-skaerm="eget-tema"] .laerer-kort.dino');
  await page.click('body[data-skaerm="forside"] [aria-label="Tegn med mig"]');
  await page.click('body[data-skaerm="lektioner"] [aria-label="Lille dino"]');
  await page.click('body[data-skaerm="valg"] [aria-label="Tegn på papir"]');
  await page.waitForSelector('body[data-skaerm="lektion"] .guide .nu path');
  tjek(!(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)), 'browseren beder stadig om ro');
  await page.waitForFunction(() => {
    const p = document.querySelector('.guide .nu path');
    const off = parseFloat(p.style.strokeDashoffset);
    const L = p.getTotalLength();
    return off > 0.1 * L && off < 0.9 * L && Number(document.querySelector('.guide .spids').getAttribute('cx')) > 0;
  }, null, { timeout: 5000 }).catch(() => { throw new Error('stregen tegnede sig ikke selv (intet dash-offset midt i stregen)'); });
  const trin = await page.evaluate(() => self.LEKTIONER.find((l) => l.id === 'lille-dino').trin.length);
  for (let i = 0; i < trin; i++) {
    await page.waitForFunction((n) => [...document.querySelectorAll('.prikker i')].findIndex((x) => x.classList.contains('nu')) === n, i);
    await page.click('[aria-label="Næste"]');
  }
  await page.waitForSelector('body[data-skaerm="vis"] .tavle canvas');
  // Mørke punkter (stregerne) på filmens lærred: hvert 4. punkt tælles. Filmen starter, når mål-billedet er hentet.
  const taelMoerke = () => {
    const c = document.querySelector('body[data-skaerm="vis"] .tavle canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 200 && d[i] < 110 && d[i + 1] < 110 && d[i + 2] < 110) n++;
    return n;
  };
  await page.waitForFunction(taelMoerke, null, { timeout: 5000 })
    .catch(() => { throw new Error('filmen startede ikke (intet tegnet på lærredet)'); });
  const tidligt = await page.evaluate(taelMoerke);
  await page.waitForTimeout(1500);
  const midt = await page.evaluate(taelMoerke);
  await page.waitForTimeout(4500);                                             // filmen er 4,2 s + 0,9 s
  const slut = await page.evaluate(taelMoerke);
  tjek(midt > tidligt && slut > midt, 'filmen spillede ikke: mørke punkter ' + [tidligt, midt, slut].join(' → '));
  tjek(!fejl.length, 'fejl i siden:\n  ' + fejl.join('\n  '));
  await context.close();
}

// L-4: et dobbelttryk på Næste i sidste trin må ikke også trykke på Farvs ✓ (Færdig), som kan ligge samme sted: så
// sprang barnet farvningen over. To hurtige klik samme sted, som en finger, der trykker to gange.
async function laerDobbelttryk(browser) {
  const fund = [];
  for (const st of STØRRELSER) {
    const context = await browser.newContext({ viewport: { width: st.width, height: st.height }, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.setDefaultTimeout(TIMEOUT);
    const nu = (n) => page.waitForFunction((i) =>
      [...document.querySelectorAll('.prikker i')].findIndex((x) => x.classList.contains('nu')) === i, n);
    await page.goto(BASE + '/');
    await page.click('body[data-skaerm="eget-tema"] .laerer-kort.dino');
    await page.click('body[data-skaerm="forside"] [aria-label="Tegn med mig"]');
    await page.click('body[data-skaerm="lektioner"] [aria-label="Lille dino"]');
    await page.click('body[data-skaerm="valg"] [aria-label="Tegn på iPad"]');
    const trin = await page.evaluate(() => self.LEKTIONER.find((l) => l.id === 'lille-dino').trin.length);
    for (let i = 0; i < trin - 1; i++) { await nu(i); await page.click('[aria-label="Næste"]'); }
    await nu(trin - 1);
    await page.waitForFunction(() => !document.querySelector('[aria-label="Næste"]').hasAttribute('aria-disabled'));
    const b = await page.locator('[aria-label="Næste"]').boundingBox();
    const x = b.x + b.width / 2;
    const y = b.y + b.height / 2;
    await page.mouse.click(x, y);
    await page.mouse.click(x, y);
    await page.waitForTimeout(800);
    const efter = await skaerm(page);
    if (efter !== 'farv') fund.push(st.navn + ': dobbelttrykket endte på «' + efter + '», ikke på Farv');
    else if (!(await page.isEnabled('[aria-label="Færdig"]'))) fund.push(st.navn + ': Farvs ✓ er stadig spærret efter pausen');
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// L-b (review 01-12): de fire temaer står på én række på iPad på langs, også en 10,2"/9,7"-iPad (1080/1024 bred), og
// 2×2 på højkant. Ingen flise er under 200 px bred, og fire på én række er højst 300 px brede hver.
async function temaRaekker(browser) {
  const fund = [];
  for (const [w, h, raekker] of [[1180, 820, 1], [1080, 810, 1], [1024, 768, 1], [820, 1180, 2], [768, 1024, 2]]) {
    const { context, page } = await nyKontekst(browser, null, { width: w, height: h });
    await page.goto(BASE + '/');
    await page.click('body[data-skaerm="eget-tema"] .store-kort .flise >> nth=0');
    await page.click('body[data-skaerm="forside"] .stort.start');
    await page.waitForSelector('body[data-skaerm="temaer"] .gitter .flise');
    const r = await page.evaluate(() => [...document.querySelectorAll('.gitter .flise')].map((f) => {
      const b = f.getBoundingClientRect();
      return { top: Math.round(b.top), bredde: Math.round(b.width) };
    }));
    const st = w + '×' + h + ': ';
    const antalRaekker = new Set(r.map((x) => x.top)).size;
    if (r.length !== 4) fund.push(st + r.length + ' temaer, ventede 4');
    if (antalRaekker !== raekker) fund.push(st + antalRaekker + ' rækker, ventede ' + raekker);
    for (const x of r) if (x.bredde < 200 || (raekker === 1 && x.bredde > 300)) fund.push(st + 'en flise er ' + x.bredde + ' px bred');
    await page.screenshot({ path: path.join(UD, 'temaer-' + w + 'x' + h + '.png') });
    await context.close();
  }
  tjek(!fund.length, fund.length + ' fejl:\n    ' + fund.join('\n    '));
}

// UI-review 01-12 (MELLEM 1): i mørkt tema skal gavens stiplede kant og ikon kunne ses mod himlen (mindst 3:1 mod
// himlens lyseste farve, --himmel-top). Blæk gav ca. 1,1–1,3:1, så barnet så kun tre prikker i tomrummet.
async function gaveMoerk(browser) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, colorScheme: 'dark' });
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  await page.goto(BASE + '/');
  await page.waitForSelector('body[data-skaerm]');
  const r = await page.evaluate(() => {
    const lys = (rgb) => {
      const [r, g, b] = rgb.match(/\d+(\.\d+)?/g).slice(0, 3).map((x) => {
        const c = Number(x) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const kontrast = (a, b) => { const [x, y] = [lys(a), lys(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const d = document.createElement('div');
    d.className = 'gave';
    document.body.append(d);
    const s = getComputedStyle(d);
    const himmel = getComputedStyle(document.documentElement).getPropertyValue('--himmel-top').trim();
    const p = document.createElement('div');
    p.style.color = himmel;
    document.body.append(p);
    const bag = getComputedStyle(p).color;
    return { kant: kontrast(s.borderTopColor, bag), ikon: kontrast(s.color, bag) };
  });
  await context.close();
  tjek(r.kant >= 3, 'gavens kant har kun ' + r.kant.toFixed(2) + ':1 mod himlen i mørkt tema');
  tjek(r.ikon >= 3, 'gavens ikon har kun ' + r.ikon.toFixed(2) + ':1 mod himlen i mørkt tema');
}

const TJEK = [
  { navn: 'roeg-ipad', fn: (b) => koer(b, STØRRELSER[0]) },
  { navn: 'roeg-telefon', fn: (b) => koer(b, STØRRELSER[1]) },
  { navn: 'laer-ipad', fn: (b) => laerFlow(b, STØRRELSER[0], { moerk: false, paaPapir: false }) },
  { navn: 'laer-telefon', fn: (b) => laerFlow(b, STØRRELSER[1], { moerk: false, paaPapir: false }) },
  { navn: 'laer-moerk', fn: (b) => laerFlow(b, STØRRELSER[0], { moerk: true, paaPapir: true }) },
  { navn: 'laer-langs', fn: (b) => laerFlow(b, STØRRELSER[2], { moerk: false, paaPapir: false }) },
  { navn: 'laer-bevaegelse', fn: laerBevaegelse },
  { navn: 'laer-dobbelttryk', fn: laerDobbelttryk },
  { navn: 'c1', fn: c1IndexedDbLukket },
  { navn: 'c3', fn: c3GenindlaesEfterGem },
  { navn: 'c5', fn: c5FejlOgFest },
  { navn: 'ui1', fn: ui1Telefon },
  { navn: 'ui2', fn: ui2BobleLukker },
  { navn: 'ui3', fn: ui3BobleLandskab },
  { navn: 'ui4', fn: ui4AdvarselFlytterIntet },
  { navn: 'farvelaeg-lav', fn: farvelaegLav },
  { navn: 'tema-raekker', fn: temaRaekker },
  { navn: 'gave-moerk', fn: gaveMoerk },
];

(async () => {
  fs.mkdirSync(UD, { recursive: true });
  const valgte = process.argv.slice(4);
  const ukendte = valgte.filter((n) => !TJEK.some((x) => x.navn === n));
  if (ukendte.length) throw new Error('ukendt tjek: ' + ukendte.join(', ') + ' (findes: ' + TJEK.map((x) => x.navn).join(', ') + ')');
  const browser = await webkit.launch();
  let rød = 0;
  let koert = 0;
  for (const x of TJEK.filter((y) => !valgte.length || valgte.includes(y.navn))) {
    koert++;
    try { await x.fn(browser); console.log('✓ e2e ' + x.navn); }
    catch (e) { rød++; console.error('✗ e2e ' + x.navn + ': ' + e.message); }
  }
  await browser.close();
  console.log(rød ? '✗ ' + rød + ' af ' + koert + ' tjek røde' : '✓ e2e grøn: ' + koert + ' tjek — billeder i ' + UD);
  process.exit(rød ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
