// Tjekker skallen i index.html: ⚠ skal have U+FE0E efter sig (vis som tegn), ellers kan iOS gøre den til en farvet emoji.
'use strict';
const fs = require('fs');
const path = require('path');

const index = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const fejl = [];

const advarsel = (index.match(/<button id="advarsel"[^>]*>([^<]*)<\/button>/) || [])[1];
if (advarsel === undefined) fejl.push('index.html har ingen <button id="advarsel">');
else if (!/^⚠(?:&#xFE0E;|︎)$/i.test(advarsel)) {
  fejl.push('⚠ skal skrives som ⚠&#xFE0E; (tegn, ikke emoji), men er ' + JSON.stringify(advarsel));
}

if (fejl.length) { console.error('✗ test-index:\n  ' + fejl.join('\n  ')); process.exit(1); }
console.log('✓ test-index: ⚠ vises som tegn');
