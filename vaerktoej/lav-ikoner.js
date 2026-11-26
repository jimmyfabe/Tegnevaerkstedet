#!/usr/bin/env node
// Laver hjemmeskærm-ikonerne ikoner/ikon-180.png (iOS), -192.png og -512.png (manifest.json) ud fra ikoner/ikon.svg
// (logo 1 «Regnbuen»). Playwright (WebKit) er kun et værktøj her og aldrig en del af appen. Tungt: kør gennem låsen:
//   NODE_PATH=C:/Users/Jimmy/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules \
//     bash ~/.claude/tung-koersel.sh "tegnevaerk: ikoner" node vaerktoej/lav-ikoner.js
// Bagefter: node test/test-sw.js (ikonerne står i FILER i sw.js, så VERSION skal hæves).
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROD = path.join(__dirname, '..');
const KILDE = path.join(ROD, 'ikoner', 'ikon.svg');
const STOERRELSER = [180, 192, 512];
const BAGGRUND = '#fff4e6'; // logoets egen baggrund, så kanterne ikke får en fremmed farve

// Finder Playwright lokalt eller globalt. Hvert forsøgs fejl gemmes og vises, hvis ingen virker (code review 3c/C:
// en Playwright, der var installeret men i stykker, eller en manglende npm, forsvandt bag «blev ikke fundet»).
function hentPlaywright() {
  const aarsager = [];
  const proev = (p) => {
    try { return require(p); } catch (e) { aarsager.push(p + ': ' + e.message.split('\n')[0]); return null; }
  };
  const lokal = proev('playwright');
  if (lokal) return lokal;
  try {
    const glob = execSync('npm root -g', { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
    for (const p of [path.join(glob, 'playwright'), path.join(glob, '@playwright', 'cli', 'node_modules', 'playwright')]) {
      const pw = proev(p);
      if (pw) return pw;
    }
  } catch (e) {
    aarsager.push('npm root -g: ' + e.message.split('\n')[0]);
  }
  throw new Error('Playwright blev ikke fundet (' + aarsager.join('; ') +
    '). Sæt NODE_PATH til den globale @playwright/cli/node_modules.');
}

async function main() {
  if (!fs.existsSync(KILDE)) throw new Error('mangler ' + path.relative(ROD, KILDE));
  const svg = fs.readFileSync(KILDE);
  if (!/<svg[\s>]/.test(svg.toString('utf8'))) throw new Error(path.relative(ROD, KILDE) + ' er ikke en SVG');
  const data = 'data:image/svg+xml;base64,' + svg.toString('base64');
  const { webkit } = hentPlaywright();
  const browser = await webkit.launch();
  try {
    for (const n of STOERRELSER) {
      const side = await browser.newPage({ viewport: { width: n, height: n }, deviceScaleFactor: 1 });
      await side.setContent('<!doctype html><html><body style="margin:0;background:' + BAGGRUND + '">' +
        '<img id="i" width="' + n + '" height="' + n + '" style="display:block" src="' + data + '"></body></html>');
      await side.waitForFunction(() => document.getElementById('i').complete);
      const ok = await side.evaluate(() => document.getElementById('i').naturalWidth > 0);
      if (!ok) throw new Error('WebKit kunne ikke tegne ' + path.relative(ROD, KILDE));
      const ud = path.join(ROD, 'ikoner', 'ikon-' + n + '.png');
      await side.screenshot({ path: ud, clip: { x: 0, y: 0, width: n, height: n } });
      await side.close();
      console.log('Skrev ' + path.relative(ROD, ud) + ' (' + fs.statSync(ud).size + ' byte)');
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error('✗ lav-ikoner: ' + e.message); process.exit(1); });
