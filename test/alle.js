// Kører alle enhedstests hver for sig (exit 1 ved én rød). Kører også før hvert commit (.githooks/pre-commit).
// E2e (test-e2e.js) er ikke med: den kræver en server og en browser og går gennem ~/.claude/tung-koersel.sh.
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const tests = fs.readdirSync(__dirname).filter((f) => /^test-.*\.js$/.test(f) && f !== 'test-e2e.js').sort();
let roede = 0;
for (const f of tests) {
  const r = spawnSync(process.execPath, [path.join(__dirname, f)], { stdio: 'inherit' });
  if (r.status !== 0) { roede++; console.error('✗ ' + f + ' er rød'); }
}
const motiver = spawnSync(process.execPath, [path.join(__dirname, '..', 'vaerktoej', 'lav-motivliste.js'), '--tjek'], { stdio: 'inherit' });
if (motiver.status !== 0) roede++;
console.log(roede ? '✗ ' + roede + ' røde' : '✓ alle ' + (tests.length + 1) + ' grønne');
process.exit(roede ? 1 : 0);
