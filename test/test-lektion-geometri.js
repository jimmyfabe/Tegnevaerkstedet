// De gemte farver i en lektionstegning har nøgler («p» + indekset på områdets første punkt), som laer.js (lavFyld)
// regner ud fra lektionens streger og barnets egne streger. Ændres en udgivet lektions geometri, den kode, der
// tegner grænsen, eller den kode, der laver og læser nøglerne, lander barnets farver i forkerte felter (eller
// forsvinder), og tegningerne er børnenes eneste kopi. Testen er derfor rød, når:
//   - en lektions streger eller prikker er ændret, eller lektionen er fjernet (fingeraftryk pr. lektion), eller
//   - «motoren» er ændret: W, H, N, GRAENSE, NOEGLE_RE, omraade, fraNoegle, linjer, tegnLinje, lavGraense og lavFyld
//     (med farv, som laver nøglen) i laer.js, og BREDDE, HOEJDE, trykFaktor, lavStregTegner og tegnAlle i tegn.js
//     (barnets streger er en del af grænsen).
// Replikker, navne, farver og målpunkter må ændres frit.
//   node test/test-lektion-geometri.js            → tjek
//   node test/test-lektion-geometri.js --opdater  → skriv fingeraftryk for NYE lektioner (ændrer aldrig et eksisterende)
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROD = path.join(__dirname, '..');
const AFTRYK = path.join(__dirname, 'lektion-geometri.json');
const RAAD = 'Skal en udgivet lektion ændres, så giv den et nyt id (de gamle tegninger bliver liggende urørt), eller skriv ' +
  'en migrering af felternes nøgler i gem.js med en test, og ret derefter fingeraftrykket i test/lektion-geometri.json i hånden.';

const sha = (x) => crypto.createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex');
const laes = (f) => fs.readFileSync(path.join(ROD, f), 'utf8');

// Kildeteksten til en funktion på øverste niveau i filens IIFE (to mellemrums indrykning), fundet ved at tælle klammer.
function funktion(kilde, fil, navn) {
  const start = kilde.indexOf('\n  function ' + navn + '(');
  assert.ok(start >= 0, fil + ': fandt ikke function ' + navn);
  let dybde = 0;
  for (let i = kilde.indexOf('{', start); i < kilde.length; i++) {
    if (kilde[i] === '{') dybde++;
    else if (kilde[i] === '}' && --dybde === 0) return kilde.slice(start + 1, i + 1);
  }
  throw new Error(fil + ': function ' + navn + ' slutter ikke');
}
function konstant(kilde, fil, navn) {
  const m = new RegExp('\\n  const ' + navn + ' = ([^;]+);').exec(kilde);
  assert.ok(m, fil + ': fandt ikke const ' + navn);
  return m[1].trim();
}

function motor() {
  const laer = laes('laer.js');
  const tegn = laes('tegn.js');
  return sha([
    ['W', 'H', 'N', 'GRAENSE', 'NOEGLE_RE'].map((n) => konstant(laer, 'laer.js', n)),
    ['omraade', 'fraNoegle', 'linjer', 'tegnLinje', 'lavGraense', 'lavFyld'].map((n) => funktion(laer, 'laer.js', n)),
    ['BREDDE', 'HOEJDE'].map((n) => konstant(tegn, 'tegn.js', n)),
    ['trykFaktor', 'lavStregTegner', 'tegnAlle'].map((n) => funktion(tegn, 'tegn.js', n)),
  ]);
}

// Kun det, der former grænsen: stregernes punkter (og om de er lukkede) og prikkerne, trin for trin.
function geometri(lek) {
  return sha(lek.trin.map((t) => ({ s: t.streger.map((s) => [s.p, !!s.z]), c: t.cirkler })));
}

const ctx = {};
ctx.self = ctx;
vm.runInNewContext(laes('lektioner.js'), ctx, { filename: 'lektioner.js' });
const nu = { motor: motor(), lektioner: {} };
for (const l of ctx.LEKTIONER) nu.lektioner[l.id] = geometri(l);

const gemt = fs.existsSync(AFTRYK) ? JSON.parse(fs.readFileSync(AFTRYK, 'utf8')) : { motor: null, lektioner: {} };

if (process.argv.includes('--opdater')) {
  const ny = { motor: gemt.motor || nu.motor, lektioner: Object.assign({}, gemt.lektioner) };
  const tilfoejet = Object.keys(nu.lektioner).filter((id) => !(id in ny.lektioner));
  for (const id of tilfoejet) ny.lektioner[id] = nu.lektioner[id];
  fs.writeFileSync(AFTRYK, JSON.stringify(ny, null, 1) + '\n');
  console.log('✓ lektion-geometri: ' + (tilfoejet.length ? 'tilføjet ' + tilfoejet.join(', ') : 'intet nyt') +
    (gemt.motor ? '' : ' (+ motoren)') + '. Eksisterende fingeraftryk ændres aldrig her.');
  process.exit(0);
}

const fejl = [];
if (gemt.motor !== nu.motor) {
  fejl.push('koden, der tegner spandens grænse eller laver felternes nøgler (laer.js/tegn.js), er ændret: de gemte ' +
    'farver kan lande i forkerte felter.');
}
for (const [id, aftryk] of Object.entries(gemt.lektioner)) {
  if (!(id in nu.lektioner)) fejl.push('lektionen «' + id + '» findes ikke længere: barnets tegninger af den bliver usynlige.');
  else if (nu.lektioner[id] !== aftryk) fejl.push('lektionen «' + id + '» har fået ændret streger: de gemte farver lander i forkerte felter.');
}
const nye = Object.keys(nu.lektioner).filter((id) => !(id in gemt.lektioner));
if (nye.length) fejl.push('nye lektioner uden fingeraftryk: ' + nye.join(', ') + ' (kør node test/test-lektion-geometri.js --opdater).');

if (fejl.length) {
  for (const f of fejl) console.error('✗ ' + f);
  if (fejl.length > (nye.length ? 1 : 0)) console.error('  ' + RAAD);
  process.exit(1);
}
console.log('✓ test-lektion-geometri: ' + Object.keys(nu.lektioner).length + ' lektioner og motoren uændrede');
