#!/usr/bin/env node
// Tjekker alle motiv-SVG'er mod docs/MOTIV-FORMAT.md og skriver motiver.js.
//   node vaerktoej/lav-motivliste.js          → tjek + skriv motiver.js
//   node vaerktoej/lav-motivliste.js --tjek   → tjek + fejl, hvis motiver.js ikke passer til filerne (bruges af testene)
'use strict';
const fs = require('fs');
const path = require('path');

const ROD = path.join(__dirname, '..');
const TEMAER = ['dino', 'enhjorning', 'dyr', 'hav', 'jul'];
const ELEMENTER = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
const ATTRIBUTTER = new Set(['id', 'class', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'points',
  'x1', 'y1', 'x2', 'y2', 'transform', 'data-navn', 'data-niveau', 'xmlns', 'viewBox']);
const FIGURER = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
const MAKS_BYTES = 40 * 1024;
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const FELTER_PR_NIVEAU = { 1: [6, 15], 2: [15, 35], 3: [35, 90] };

// Meget lille tag-læser: vores egne filer har ingen CDATA, entiteter eller indlejret tekst.
function laesTags(tekst) {
  const tags = [];
  const fejl = [];
  const uden = tekst.replace(/<\?xml[^>]*\?>/, '').replace(/<!--[\s\S]*?-->/g, '');
  const re = /<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>/g;
  let m;
  let sidst = 0;
  while ((m = re.exec(uden))) {
    const mellem = uden.slice(sidst, m.index);
    if (mellem.trim()) fejl.push('tekst uden for et tag: "' + mellem.trim().slice(0, 30) + '"');
    sidst = re.lastIndex;
    const attrs = {};
    const ar = /([a-zA-Z_:][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;
    let a;
    const rest = m[3];
    let brugt = '';
    while ((a = ar.exec(rest))) {
      attrs[a[1]] = a[3] !== undefined ? a[3] : a[4];
      brugt += a[0];
    }
    const tilbage = rest.replace(ar, '').trim();
    if (tilbage) fejl.push('<' + m[2] + '> har en attribut, der ikke kan læses: "' + tilbage.slice(0, 30) + '"');
    tags.push({ slut: m[1] === '/', navn: m[2], attrs, tom: m[4] === '/' });
  }
  if (uden.slice(sidst).trim()) fejl.push('tekst efter sidste tag');
  return { tags, fejl };
}

// Bygger et træ af tags og melder ubalance.
function byggTrae(tags, fejl) {
  const rod = { navn: '#rod', attrs: {}, boern: [] };
  const stak = [rod];
  for (const t of tags) {
    if (t.slut) {
      const top = stak.pop();
      if (!top || top.navn !== t.navn) { fejl.push('</' + t.navn + '> passer ikke'); return rod; }
      continue;
    }
    const knude = { navn: t.navn, attrs: t.attrs, boern: [] };
    stak[stak.length - 1].boern.push(knude);
    if (!t.tom) stak.push(knude);
  }
  if (stak.length !== 1) fejl.push('et tag lukkes ikke: <' + stak[stak.length - 1].navn + '>');
  return rod;
}

function gennemgaa(knude, fn) {
  fn(knude);
  for (const b of knude.boern) gennemgaa(b, fn);
}

function tal(v) { return Number(v); }

// Tjekker én fil. slags = 'farvelaeg' | 'trin'. Returnerer { fejl: [], navn, niveau, felter, trin }.
function tjekSvg(tekst, slags) {
  const fejl = [];
  if (Buffer.byteLength(tekst, 'utf8') > MAKS_BYTES) fejl.push('filen er over 40 KB');
  if (/<!--[\s\S]*?-->/.test(tekst) && /<!--[^>]*[A-ZÆØÅ][a-zæøå]+\s[A-ZÆØÅ][a-zæøå]+/.test(tekst)) {
    fejl.push('kommentar med noget, der ligner et navn — fjern kommentarerne');
  }
  const { tags, fejl: lf } = laesTags(tekst);
  fejl.push(...lf);
  const rod = byggTrae(tags, fejl);
  const svg = rod.boern[0];
  if (!svg || svg.navn !== 'svg' || rod.boern.length !== 1) {
    fejl.push('filen skal have præcis ét <svg> som rod');
    return { fejl };
  }
  if (svg.attrs.xmlns !== 'http://www.w3.org/2000/svg') fejl.push('xmlns mangler eller er forkert');
  if (svg.attrs.viewBox !== '0 0 1000 800') fejl.push('viewBox skal være "0 0 1000 800"');
  const navn = (svg.attrs['data-navn'] || '').trim();
  if (!navn) fejl.push('data-navn mangler');
  const niveau = tal(svg.attrs['data-niveau']);
  if (![1, 2, 3].includes(niveau)) fejl.push('data-niveau skal være 1, 2 eller 3');

  const ider = new Set();
  gennemgaa(svg, (k) => {
    if (k.navn === '#rod') return;
    if (!ELEMENTER.has(k.navn)) fejl.push('<' + k.navn + '> er ikke tilladt');
    for (const [a, v] of Object.entries(k.attrs)) {
      if (!ATTRIBUTTER.has(a)) fejl.push('<' + k.navn + '> har attributten ' + a + ', som ikke er tilladt');
      if (/^on/i.test(a) || /href/i.test(a)) fejl.push('<' + k.navn + '> har ' + a);
      if (/url\(|javascript:/i.test(v)) fejl.push('<' + k.navn + '> ' + a + ' indeholder url( eller javascript:');
      if (a !== 'data-navn' && /\d\.\d{2,}/.test(v)) fejl.push('<' + k.navn + '> ' + a + ' har mere end 1 decimal');
    }
    if (k.attrs.id !== undefined) {
      if (!ID_RE.test(k.attrs.id)) fejl.push('id "' + k.attrs.id + '" må kun have a–z, 0–9 og bindestreg');
      if (ider.has(k.attrs.id)) fejl.push('id "' + k.attrs.id + '" står to gange');
      ider.add(k.attrs.id);
    }
  });

  const resultat = { fejl, navn, niveau };
  if (slags === 'farvelaeg') {
    const grupper = svg.boern;
    const tilladt = ['felter', 'streger', 'sort'];
    for (const g of grupper) {
      if (g.navn !== 'g' || !tilladt.includes(g.attrs.id)) fejl.push('roden må kun have <g id="felter|streger|sort">');
    }
    const felterG = grupper.find((g) => g.attrs.id === 'felter');
    if (!felterG) { fejl.push('<g id="felter"> mangler'); return resultat; }
    const felter = [];
    gennemgaa(felterG, (k) => {
      if (k === felterG) return;
      if (k.navn === 'g') { if (k.attrs.id) fejl.push('en <g> i felter må ikke have id (kun figurerne)'); return; }
      if (k.navn === 'line' || k.navn === 'polyline') fejl.push('<' + k.navn + '> er ikke en lukket flade (felter)');
      if (!k.attrs.id) fejl.push('<' + k.navn + '> i felter mangler id');
      if (k.navn === 'path' && !/z\s*$/i.test((k.attrs.d || '').trim())) fejl.push('felt "' + k.attrs.id + '": stien lukkes ikke med Z');
      felter.push(k.attrs.id);
    });
    resultat.felter = felter.length;
    const graense = FELTER_PR_NIVEAU[niveau];
    if (graense && (felter.length < graense[0] || felter.length > graense[1])) {
      fejl.push('niveau ' + niveau + ' skal have ' + graense[0] + '–' + graense[1] + ' felter (har ' + felter.length + ')');
    }
  } else {
    const trin = svg.boern;
    for (const g of trin) {
      const kl = (g.attrs.class || '').split(/\s+/);
      if (g.navn !== 'g' || !kl.includes('trin')) fejl.push('roden må kun have <g class="trin">');
      let figurer = 0;
      gennemgaa(g, (k) => { if (FIGURER.has(k.navn)) figurer++; });
      if (!figurer) fejl.push('et trin er tomt');
    }
    resultat.trin = trin.length;
    if (trin.length < 4 || trin.length > 10) fejl.push('trin-motiver skal have 4–10 trin (har ' + trin.length + ')');
  }
  return resultat;
}

function findMotiver() {
  const liste = { farvelaeg: [], trin: [] };
  const fejl = [];
  const filnavn = (f) => /^[a-z0-9][a-z0-9-]*\.svg$/.test(f);
  const fvRod = path.join(ROD, 'motiver', 'farvelaeg');
  if (fs.existsSync(fvRod)) {
    for (const tema of fs.readdirSync(fvRod).sort()) {
      if (!TEMAER.includes(tema)) { fejl.push('ukendt tema-mappe: ' + tema); continue; }
      for (const f of fs.readdirSync(path.join(fvRod, tema)).sort()) {
        const rel = 'motiver/farvelaeg/' + tema + '/' + f;
        if (!filnavn(f)) { fejl.push(rel + ': filnavnet skal være a–z, 0–9, bindestreg og .svg'); continue; }
        const r = tjekSvg(fs.readFileSync(path.join(ROD, rel), 'utf8'), 'farvelaeg');
        r.fejl.forEach((e) => fejl.push(rel + ': ' + e));
        liste.farvelaeg.push({ id: f.slice(0, -4), tema, navn: r.navn, niveau: r.niveau, fil: rel, felter: r.felter });
      }
    }
  }
  const trinRod = path.join(ROD, 'motiver', 'trin');
  if (fs.existsSync(trinRod)) {
    for (const f of fs.readdirSync(trinRod).sort()) {
      const rel = 'motiver/trin/' + f;
      if (!filnavn(f)) { fejl.push(rel + ': filnavnet skal være a–z, 0–9, bindestreg og .svg'); continue; }
      const r = tjekSvg(fs.readFileSync(path.join(ROD, rel), 'utf8'), 'trin');
      r.fejl.forEach((e) => fejl.push(rel + ': ' + e));
      liste.trin.push({ id: f.slice(0, -4), navn: r.navn, niveau: r.niveau, fil: rel, trin: r.trin });
    }
  }
  const ider = new Set();
  for (const m of liste.farvelaeg) {
    if (ider.has(m.id)) fejl.push('id "' + m.id + '" findes i to temaer');
    ider.add(m.id);
  }
  return { liste, fejl };
}

function skrivIndhold(liste) {
  return '// Skrevet af vaerktoej/lav-motivliste.js — ret ikke i hånden.\n' +
    'self.MOTIVER = ' + JSON.stringify(liste, null, 1) + ';\n';
}

if (require.main === module) {
  const { liste, fejl } = findMotiver();
  if (fejl.length) {
    console.error('✗ ' + fejl.length + ' fejl i motiverne:\n  ' + fejl.join('\n  '));
    process.exit(1);
  }
  const indhold = skrivIndhold(liste);
  const fil = path.join(ROD, 'motiver.js');
  if (process.argv.includes('--tjek')) {
    const nu = fs.existsSync(fil) ? fs.readFileSync(fil, 'utf8') : '';
    if (nu !== indhold) {
      console.error('✗ motiver.js passer ikke til filerne — kør: node vaerktoej/lav-motivliste.js');
      process.exit(1);
    }
  } else {
    fs.writeFileSync(fil, indhold);
  }
  console.log('✓ ' + liste.farvelaeg.length + ' farvelægninger, ' + liste.trin.length + ' trin-motiver');
}

module.exports = { tjekSvg, findMotiver, skrivIndhold, TEMAER };
