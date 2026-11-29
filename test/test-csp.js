// Tjekker sikkerhedspolitikken (CSP) i index.html: ingen plugins (object-src 'none'), og billeder kun fra appen
// selv og blob: (miniaturerne). data: må ikke tillades, og derfor må ingen app-fil bruge en data:-adresse.
'use strict';
const fs = require('fs');
const path = require('path');

const ROD = path.join(__dirname, '..');
const fejl = [];

const index = fs.readFileSync(path.join(ROD, 'index.html'), 'utf8');
const csp = (index.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1];
if (!csp) fejl.push('index.html har ingen CSP');
const regler = {};
for (const del of (csp || '').split(';')) {
  const [navn, ...vaerdier] = del.trim().split(/\s+/);
  if (navn) regler[navn] = vaerdier;
}
const ens = (a, b) => JSON.stringify(a) === JSON.stringify(b);
if (!ens(regler['object-src'], ["'none'"])) fejl.push("object-src skal være 'none' (er: " + regler['object-src'] + ')');
if (!ens(regler['img-src'], ["'self'", 'blob:'])) fejl.push("img-src skal være 'self' blob: (er: " + regler['img-src'] + ')');
if (!ens(regler['script-src'], ["'self'"])) fejl.push("script-src skal være 'self' (er: " + regler['script-src'] + ')');

// Ingen app-fil må have brug for data: (ellers ville CSP'en bryde den). CSP-linjen selv tæller ikke med.
for (const f of ['index.html', 'app.js', 'app.css', 'gem.js', 'tegn.js', 'laer.js', 'lektioner.js', 'manifest.json']) {
  const tekst = fs.readFileSync(path.join(ROD, f), 'utf8').replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '');
  if (/\bdata:/.test(tekst)) fejl.push(f + ' bruger en data:-adresse, som CSP\'en ikke tillader');
}

if (fejl.length) { console.error('✗ test-csp:\n  ' + fejl.join('\n  ')); process.exit(1); }
console.log('✓ test-csp: ' + Object.keys(regler).length + ' regler');
