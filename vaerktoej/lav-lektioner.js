#!/usr/bin/env node
// Tjekker lektionerne i lektioner/*.svg («Tegn med mig») og skriver lektioner.js.
//   node vaerktoej/lav-lektioner.js          → tjek + skriv lektioner.js
//   node vaerktoej/lav-lektioner.js --tjek   → tjek + fejl, hvis lektioner.js ikke passer til filerne (bruges af testene)
// Formatet (se også vaerktoej/lav-geometri.js): <svg viewBox="0 0 1000 800" data-navn data-tema data-niveau data-farv>
//   <g class="trin" data-replik="…"> <path d="M x y L x y … [Z]"/> … </g>     ét trin: stregerne tegnes i rækkefølge
//   <g class="trin sort" data-replik="…"> <circle cx cy r/> … </g>             sorte prikker (fx pupillen)
//   <g class="maal" data-inde="#rrggbb"> <circle cx cy r fill="#rrggbb"/> … </g>  mål-billedets farver: fyld fra hvert
//   punkt; data-inde (valgfri) farver alt, der ikke kan nås udefra, før punkterne.
// Mål-billedet (lektioner/<id>.png) laves af vaerktoej/lav-billeder.js og skal stå i FILER i sw.js.
'use strict';
const fs = require('fs');
const path = require('path');

const ROD = path.join(__dirname, '..');
const MAPPE = path.join(ROD, 'lektioner');
const UD = path.join(ROD, 'lektioner.js');
const TEMAER = ['dino', 'enhjorning', 'dyr', 'hav', 'jul'];
const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const FARVE_RE = /^#[0-9a-f]{6}$/;
const MAKS_TRIN = 9;
const MAKS_TEKST = 80;
const W = 1000;
const H = 800;

const attrs = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
const tekst = (s) => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const tal = (v) => (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN);

// Én sti: kun absolutte M/L og et afsluttende Z. Svarer { p: [[x, y] …], z } eller kaster.
function laesSti(d) {
  const z = /\s*Z\s*$/.test(d);
  const krop = d.replace(/\s*Z\s*$/, '').trim();
  if (!/^M\s*-?[\d.]+\s+-?[\d.]+(\s*L\s*-?[\d.]+\s+-?[\d.]+)*$/.test(krop)) throw new Error('sti med andet end M/L/Z: ' + d.slice(0, 40));
  const n = krop.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const p = [];
  for (let i = 0; i < n.length; i += 2) p.push([n[i], n[i + 1]]);
  if (p.length < 2) throw new Error('sti med under 2 punkter');
  return { p, z };
}
function iPapiret(x, y, hvad) {
  if (!(x >= 0 && x <= W && y >= 0 && y <= H)) throw new Error(hvad + ' uden for papiret: ' + x + ',' + y);
}

// Læser én lektion. Svarer lektionen eller kaster med en forklaring.
function laesLektion(fil) {
  const id = path.basename(fil, '.svg');
  if (!ID_RE.test(id)) throw new Error('filnavnet skal være små bogstaver, tal og bindestreg');
  const kilde = fs.readFileSync(fil, 'utf8');
  const rod = /^<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(kilde.trim());
  if (!rod) throw new Error('ikke én <svg> … </svg>');
  const a = attrs(rod[1]);
  if (a.viewBox !== '0 0 1000 800') throw new Error('viewBox skal være "0 0 1000 800"');
  const navn = tekst(a['data-navn'] || '');
  const farv = tekst(a['data-farv'] || '');
  const niveau = Number(a['data-niveau']);
  if (!navn || navn.length > 30) throw new Error('data-navn mangler eller er for langt');
  if (!farv || farv.length > MAKS_TEKST) throw new Error('data-farv (replikken til farvningen) mangler eller er for lang');
  if (!TEMAER.includes(a['data-tema'])) throw new Error('ukendt data-tema ' + a['data-tema']);
  if (![1, 2, 3].includes(niveau)) throw new Error('data-niveau skal være 1, 2 eller 3');

  const trin = [];
  let maal = null;
  const rest = rod[2].replace(/<g\b([^>]*)>([\s\S]*?)<\/g>/g, (_, ga, indhold) => {
    const g = attrs(ga);
    if (g.class === 'maal') {
      if (maal) throw new Error('mere end én <g class="maal">');
      if (g['data-inde'] && !FARVE_RE.test(g['data-inde'])) throw new Error('data-inde skal være #rrggbb');
      const froe = [...indhold.matchAll(/<circle\b([^>]*)\/>/g)].map((m) => {
        const c = attrs(m[1]);
        const x = tal(c.cx);
        const y = tal(c.cy);
        iPapiret(x, y, 'målpunkt');
        if (!FARVE_RE.test(c.fill || '')) throw new Error('målpunkt uden fill="#rrggbb"');
        return [x, y, c.fill];
      });
      if (indhold.replace(/<circle\b[^>]*\/>/g, '').trim()) throw new Error('<g class="maal"> må kun have <circle/>');
      maal = { inde: g['data-inde'] || null, froe };
      return '';
    }
    if (g.class !== 'trin' && g.class !== 'trin sort') throw new Error('ukendt gruppe class="' + g.class + '"');
    const replik = tekst(g['data-replik'] || '');
    if (!replik || replik.length > MAKS_TEKST) throw new Error('trin ' + (trin.length + 1) + ': data-replik mangler eller er for lang');
    const t = { replik, streger: [], cirkler: [] };
    if (g.class === 'trin sort') {
      for (const m of indhold.matchAll(/<circle\b([^>]*)\/>/g)) {
        const c = attrs(m[1]);
        const x = tal(c.cx);
        const y = tal(c.cy);
        const r = tal(c.r);
        iPapiret(x, y, 'prik');
        if (!(r > 0 && r <= 60)) throw new Error('prik med r uden for 0–60');
        t.cirkler.push([x, y, r]);
      }
      if (indhold.replace(/<circle\b[^>]*\/>/g, '').trim()) throw new Error('trin sort må kun have <circle/>');
    } else {
      for (const m of indhold.matchAll(/<path\b([^>]*)\/>/g)) {
        const s = laesSti(attrs(m[1]).d || '');
        for (const [x, y] of s.p) iPapiret(x, y, 'punkt');
        t.streger.push(s);
      }
      if (indhold.replace(/<path\b[^>]*\/>/g, '').trim()) throw new Error('et trin må kun have <path/>');
    }
    if (!t.streger.length && !t.cirkler.length) throw new Error('trin ' + (trin.length + 1) + ' er tomt');
    trin.push(t);
    return '';
  });
  if (rest.trim()) throw new Error('andet end grupper i <svg>: ' + rest.trim().slice(0, 40));
  if (trin.length < 2 || trin.length > MAKS_TRIN) throw new Error('en lektion skal have 2–' + MAKS_TRIN + ' trin');
  if (!maal || !maal.froe.length) throw new Error('<g class="maal"> med mindst ét målpunkt mangler');
  return { id, navn, tema: a['data-tema'], niveau, billede: 'lektioner/' + id + '.png', farv, trin, maal };
}

function main() {
  const tjek = process.argv.includes('--tjek');
  const fejl = [];
  const lektioner = [];
  for (const f of fs.readdirSync(MAPPE).filter((x) => x.endsWith('.svg')).sort()) {
    try { lektioner.push(laesLektion(path.join(MAPPE, f))); } catch (e) { fejl.push('lektioner/' + f + ': ' + e.message); }
  }
  if (!lektioner.length && !fejl.length) fejl.push('ingen lektioner i lektioner/');
  // Mål-billederne skal findes og gemmes til brug uden net (FILER i sw.js). Billederne laves ud fra lektioner.js, så
  // når lektioner.js skrives, er det kun en advarsel; --tjek (testene) fejler.
  const sw = fs.readFileSync(path.join(ROD, 'sw.js'), 'utf8');
  const mangler = [];
  for (const l of lektioner) {
    if (!fs.existsSync(path.join(ROD, l.billede))) mangler.push(l.billede + ' mangler: kør vaerktoej/lav-billeder.js');
    if (!sw.includes("'" + l.billede + "'")) mangler.push(l.billede + ' står ikke i FILER i sw.js');
  }
  const ny = 'self.LEKTIONER = ' + JSON.stringify(lektioner) + ';\n';
  if (tjek) {
    fejl.push(...mangler);
    const nu = fs.existsSync(UD) ? fs.readFileSync(UD, 'utf8') : '';
    if (!fejl.length && nu !== ny) fejl.push('lektioner.js passer ikke til lektioner/*.svg: kør node vaerktoej/lav-lektioner.js');
  }
  if (fejl.length) { console.error('✗ lektionerne:\n  ' + fejl.join('\n  ')); process.exit(1); }
  if (!tjek) {
    fs.writeFileSync(UD, ny);
    for (const m of mangler) console.warn('⚠ ' + m);
  }
  console.log('✓ ' + lektioner.length + ' lektioner (' + lektioner.map((l) => l.id + ' ' + l.trin.length + ' trin').join(', ') + ')');
}

if (require.main === module) main();
module.exports = { laesLektion, laesSti };
