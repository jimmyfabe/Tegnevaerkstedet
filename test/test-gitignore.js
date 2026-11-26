// Tjekker, at private mapper aldrig kan komme med i et commit: git skal ignorere dem (spørger git selv).
'use strict';
const { spawnSync } = require('child_process');
const path = require('path');

const ROD = path.join(__dirname, '..');
// .claude/ rummer agenternes hukommelse og lokale indstillinger, som kan nævne pigerne (review S9).
const SKAL_IGNORERES = ['.claude/agent-memory/x.md', '.claude/settings.local.json', 'test-resultater/x.png', 'plakater/x.png', '.env'];

const fejl = [];
for (const sti of SKAL_IGNORERES) {
  const r = spawnSync('git', ['-C', ROD, 'check-ignore', '-q', '--no-index', sti], { encoding: 'utf8' });
  if (r.error) { fejl.push('git kunne ikke startes: ' + r.error.message); break; }
  if (r.status === 1) fejl.push(sti + ' er ikke ignoreret i .gitignore');
  else if (r.status !== 0) fejl.push('git check-ignore fejlede for ' + sti + ': ' + (r.stderr || r.status));
}
if (fejl.length) { console.error('✗ test-gitignore:\n  ' + fejl.join('\n  ')); process.exit(1); }
console.log('✓ test-gitignore: ' + SKAL_IGNORERES.length + ' stier ignoreres');
