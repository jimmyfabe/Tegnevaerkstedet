// Tjekker service workeren: VERSION er ens i sw.js og version.js, alle filer i FILER findes og er i git, alt index.html henter
// står i FILER, ikonerne (manifest.json og apple-touch-icon) findes og står i FILER, og at VERSION er hævet, når en
// app-fil er ændret (fingeraftrykket i test/sw-fingeraftryk.json).
//   node test/test-sw.js            → tjek
//   node test/test-sw.js --opdater  → skriv nyt fingeraftryk (kun efter at VERSION er hævet)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROD = path.join(__dirname, '..');
const AFTRYK = path.join(__dirname, 'sw-fingeraftryk.json');
const fejl = [];

const sw = fs.readFileSync(path.join(ROD, 'sw.js'), 'utf8');
const vSw = (sw.match(/const VERSION = '([^']+)'/) || [])[1];
const vSide = (fs.readFileSync(path.join(ROD, 'version.js'), 'utf8').match(/self\.VERSION = '([^']+)'/) || [])[1];
if (!vSw || !vSide) fejl.push('VERSION mangler i sw.js eller version.js');
if (vSw !== vSide) fejl.push('VERSION i sw.js (' + vSw + ') og version.js (' + vSide + ') er forskellige');

const filer = JSON.parse('[' + (sw.match(/const FILER = \[([\s\S]*?)\];/) || [, ''])[1].replace(/'/g, '"').replace(/,\s*$/, '') + ']');
// motiver.js er «self.MOTIVER = <JSON>;» (skrevet af vaerktoej/lav-motivliste.js) — læses som JSON, aldrig som kode.
const mTekst = fs.readFileSync(path.join(ROD, 'motiver.js'), 'utf8');
const M = JSON.parse(mTekst.slice(mTekst.indexOf('=') + 1).trim().replace(/;\s*$/, ''));
const alle = filer.concat(M.farvelaeg.map((x) => x.fil), M.trin.map((x) => x.fil));

// Hver fil skal være en relativ sti i appens mappe, findes og være i git med præcis den stavning. Windows skelner ikke
// store og små bogstaver, men GitHub Pages gør, og én 404 i FILER får hele service worker-installationen til at fejle
// (code review 3c/C: «Ikon-512.png» og en fil, der ikke var committet, gav grøn test).
const relativ = (s) => typeof s === 'string' && s !== '' && !/^\/|:/.test(s);
let sporet = null;
try {
  sporet = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: ROD }).toString().split('\0'));
} catch (e) {
  console.warn('⚠ test-sw: git ls-files fejlede, så det tjekkes ikke, om filerne er i git: ' + e.message.split('\n')[0]);
}
for (const f of alle) {
  if (f === './') continue;
  if (!relativ(f) || f.split('/').includes('..')) fejl.push('FILER: ' + f + ' skal være en relativ sti i appens mappe');
  else if (!fs.existsSync(path.join(ROD, f))) fejl.push('FILER nævner ' + f + ', men den findes ikke');
  else if (sporet && !sporet.has(f)) fejl.push(f + ' er ikke i git med præcis den stavning (GitHub Pages skelner store og små bogstaver)');
}
// Alt, som index.html henter lokalt (script, stylesheet, manifest, ikoner), skal være i FILER.
const index = fs.readFileSync(path.join(ROD, 'index.html'), 'utf8');
for (const m of index.matchAll(/(?:src|href)="([^"#:?]+)"/g)) {
  const f = m[1].replace(/^\.\//, '');
  if (f && !filer.includes(f)) fejl.push('index.html bruger ' + f + ', men den står ikke i FILER i sw.js');
}

// Ikonerne: manifest.json skal have 192 og 512 px (Android/Chrome), og hvert ikon skal findes, have den størrelse,
// manifestet siger, og stå i FILER. index.html skal have et apple-touch-icon (ikonet på iPad'ens hjemmeskærm).
// Stierne skal være relative: på GitHub Pages ligger appen under /Tegnevaerkstedet/, så en førende / peger forkert.
// «BREDDExHØJDE» fra PNG-filens IHDR, eller null, hvis filen ikke er en gyldig PNG.
const pngStr = (f) => {
  const b = fs.readFileSync(f);
  return b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.toString('ascii', 12, 16) === 'IHDR'
    ? b.readUInt32BE(16) + 'x' + b.readUInt32BE(20) : null;
};
const ikoner = (() => {
  try { const m = JSON.parse(fs.readFileSync(path.join(ROD, 'manifest.json'), 'utf8')); return Array.isArray(m.icons) ? m.icons : []; }
  catch (e) { fejl.push('manifest.json kan ikke læses: ' + e.message); return []; }
})();
for (const n of ['192x192', '512x512']) {
  if (!ikoner.some((i) => String(i.sizes).split(/\s+/).includes(n))) fejl.push('manifest.json har intet ikon i ' + n);
}
for (const i of ikoner) {
  if (!relativ(i.src)) { fejl.push('manifest.json: ikonet ' + JSON.stringify(i.src) + ' skal være en relativ sti'); continue; }
  const f = i.src.replace(/^\.\//, '');
  if (!filer.includes(f)) fejl.push('manifest.json nævner ikonet ' + f + ', men det står ikke i FILER i sw.js');
  if (!fs.existsSync(path.join(ROD, f))) { fejl.push('manifest.json nævner ikonet ' + f + ', men det findes ikke'); continue; }
  if (/\.png$/i.test(f)) {
    const str = pngStr(path.join(ROD, f));
    if (!str) fejl.push(f + ' er ikke en gyldig PNG');
    else if (str !== i.sizes) fejl.push('manifest.json siger ' + i.sizes + ' for ' + f + ', men filen er ' + str);
  }
}
const touchTag = (index.match(/<link\b[^>]*\brel="apple-touch-icon"[^>]*>/) || [])[0];
const touch = touchTag && (touchTag.match(/\bhref="([^"]*)"/) || [])[1];
if (!touchTag) fejl.push('index.html mangler <link rel="apple-touch-icon" href="…"> (ikonet på iPad\'ens hjemmeskærm)');
else if (!relativ(touch)) fejl.push('apple-touch-icon skal være en relativ sti (er ' + JSON.stringify(touch) + ')');
else if (!fs.existsSync(path.join(ROD, touch.replace(/^\.\//, '')))) fejl.push('apple-touch-icon ' + touch + ' findes ikke');

// Service workeren skal registreres med updateViaCache: 'none', ellers kan browseren tage sw.js' importScripts
// (motiver.js) fra sin HTTP-cache og blande en ny udgave med en gammel motivliste.
let registreringer = 0;
for (const f of filer.filter((x) => x.endsWith('.js') && x !== 'motiver.js')) {
  const kode = fs.existsSync(path.join(ROD, f)) ? fs.readFileSync(path.join(ROD, f), 'utf8') : '';
  for (const m of kode.matchAll(/serviceWorker\.register\(([^)]*)\)/g)) {
    registreringer++;
    if (!/updateViaCache:\s*'none'/.test(m[1])) fejl.push(f + ': serviceWorker.register mangler { updateViaCache: \'none\' }');
  }
}
if (!registreringer) fejl.push('fandt ingen serviceWorker.register i app-filerne');

// Fingeraftryk af alle app-filer (sw.js selv tæller med).
const hash = crypto.createHash('sha256');
for (const f of alle.filter((x) => x !== './').concat(['sw.js']).sort()) {
  hash.update(f + '\0');
  if (fs.existsSync(path.join(ROD, f))) hash.update(fs.readFileSync(path.join(ROD, f)));
}
const sha = hash.digest('hex');
const gammel = fs.existsSync(AFTRYK) ? JSON.parse(fs.readFileSync(AFTRYK, 'utf8')) : null;

if (process.argv.includes('--opdater')) {
  if (fejl.length) { console.error('✗ ' + fejl.join('\n✗ ')); process.exit(1); }
  if (gammel && gammel.sha !== sha && gammel.version === vSw) {
    console.error('✗ App-filerne er ændret, men VERSION er stadig ' + vSw + '. Hæv VERSION i sw.js og version.js først.');
    process.exit(1);
  }
  fs.writeFileSync(AFTRYK, JSON.stringify({ version: vSw, sha }, null, 1) + '\n');
  console.log('✓ fingeraftryk skrevet for ' + vSw);
  process.exit(0);
}
if (!gammel) fejl.push('test/sw-fingeraftryk.json mangler — kør node test/test-sw.js --opdater');
else if (gammel.sha !== sha) {
  fejl.push(gammel.version === vSw
    ? 'App-filerne er ændret, men VERSION er stadig ' + vSw + ': hæv VERSION i sw.js og version.js, og kør node test/test-sw.js --opdater'
    : 'VERSION er hævet til ' + vSw + ': kør node test/test-sw.js --opdater');
}
if (fejl.length) { console.error('✗ test-sw:\n  ' + fejl.join('\n  ')); process.exit(1); }
console.log('✓ test-sw: ' + vSw + ', ' + alle.length + ' filer');
