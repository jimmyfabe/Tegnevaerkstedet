#!/usr/bin/env node
// Laver billederne til «Tegn med mig» i en rigtig browser (Playwright WebKit er kun et værktøj her, aldrig en del af
// appen), med appens egen kode (laer.js), så mål-billedet er præcis det, spanden giver:
//   lektioner/<id>.png               mål-billedet for hver lektion i lektioner.js (lektionen farvet efter målpunkterne)
//   billeder/laerer-<tema>.png       lærerne som klistermærker (hvid kant, gennemsigtig baggrund), kun med --laerer
// Tungt (en browser): kør gennem låsen, fra projektmappen:
//   NODE_PATH=C:/Users/Jimmy/AppData/Roaming/npm/node_modules/@playwright/cli/node_modules \
//     bash ~/.claude/tung-koersel.sh "tegnevaerk: billeder" node vaerktoej/lav-billeder.js \
//     [--laerer dino=<dino.png> --laerer enhjorning=<enhjorning.png>]
// Lærernes kilder er FLUX-billeder (kladde/ny-retning/gennemgang/ai/), som ikke er i repoet.
// Bagefter: node vaerktoej/lav-lektioner.js --tjek og node test/test-sw.js (billederne står i FILER i sw.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROD = path.join(__dirname, '..');
const MAAL_BREDDE = 800;          // mål-billedet: 800 × 640 (5:4 som papiret)
const LAERER_BREDDE = 520;        // klistermærket højst så bredt
const TEMAER = ['dino', 'enhjorning'];

// Finder Playwright lokalt eller globalt (som vaerktoej/lav-ikoner.js).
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

// --laerer tema=sti … → { tema: sti }. Kaster ved ukendt tema eller manglende fil.
function laesArgumenter(argv) {
  const laerere = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] !== '--laerer') throw new Error('ukendt argument ' + argv[i]);
    const [tema, sti] = String(argv[++i] || '').split(/=(.+)/);
    if (!TEMAER.includes(tema)) throw new Error('--laerer skal være ' + TEMAER.join(' eller ') + '=<sti> (fik ' + argv[i] + ')');
    if (!sti || !fs.existsSync(sti)) throw new Error('lærerens billede findes ikke: ' + sti);
    laerere[tema] = path.resolve(sti);
  }
  return laerere;
}

const skrivPng = (fil, dataUrl) => {
  const m = /^data:image\/png;base64,(.+)$/.exec(dataUrl || '');
  if (!m) throw new Error('browseren gav ikke et PNG-billede til ' + fil);
  fs.mkdirSync(path.dirname(fil), { recursive: true });
  fs.writeFileSync(fil, Buffer.from(m[1], 'base64'));
  console.log('Skrev ' + path.relative(ROD, fil) + ' (' + fs.statSync(fil).size + ' byte)');
};

// I browseren: billedet uden den lyse baggrund (fyld fra kanten gennem næsten hvide punkter), med en hvid kant
// omkring og beskåret. Svarer en PNG som data-URL.
function klistermaerke(kilde, bredde) {
  return new Promise((ok, nej) => {
    const img = new Image();
    img.onerror = () => nej(new Error('billedet kunne ikke læses'));
    img.onload = () => {
      const skaer = Math.round(img.width * 0.04);           // FLUX-billedets lyse ramme med runde hjørner
      const w = img.width - 2 * skaer;
      const h = img.height - 2 * skaer;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const x = c.getContext('2d');
      x.drawImage(img, -skaer, -skaer);
      const billede = x.getImageData(0, 0, w, h);
      const d = billede.data;
      const lys = (i) => d[i * 4] > 232 && d[i * 4 + 1] > 232 && d[i * 4 + 2] > 226;
      const ude = new Uint8Array(w * h);
      const stak = [];
      for (let i = 0; i < w; i++) { stak.push(i, (h - 1) * w + i); }
      for (let j = 0; j < h; j++) { stak.push(j * w, j * w + w - 1); }
      while (stak.length) {
        const i = stak.pop();
        if (ude[i] || !lys(i)) continue;
        ude[i] = 1;
        const px = i % w;
        if (px > 0) stak.push(i - 1);
        if (px < w - 1) stak.push(i + 1);
        if (i >= w) stak.push(i - w);
        if (i < w * h - w) stak.push(i + w);
      }
      // Den hvide kant: figuren vokset KANT punkter (skiftevis 4- og 8-naboer giver en næsten rund kant).
      const KANT = Math.round(w / 70);
      let fig = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) fig[i] = ude[i] ? 0 : 1;
      const krop = fig.slice();
      for (let k = 0; k < KANT; k++) {
        const ny = fig.slice();
        for (let i = 0; i < w * h; i++) {
          if (fig[i]) continue;
          const px = i % w;
          const venstre = px > 0;
          const hoejre = px < w - 1;
          const op = i >= w;
          const ned = i < w * h - w;
          let n = (venstre && fig[i - 1]) || (hoejre && fig[i + 1]) || (op && fig[i - w]) || (ned && fig[i + w]);
          if (!n && k % 2) n = (venstre && op && fig[i - w - 1]) || (hoejre && op && fig[i - w + 1]) ||
            (venstre && ned && fig[i + w - 1]) || (hoejre && ned && fig[i + w + 1]);
          if (n) ny[i] = 1;
        }
        fig = ny;
      }
      let x0 = w; let y0 = h; let x1 = 0; let y1 = 0;
      for (let i = 0; i < w * h; i++) {
        if (!fig[i]) continue;
        const px = i % w; const py = (i / w) | 0;
        if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
        if (!krop[i]) { d[i * 4] = 255; d[i * 4 + 1] = 255; d[i * 4 + 2] = 255; }
        d[i * 4 + 3] = 255;
      }
      // Blød yderkant: alfa = andelen af figur i 3×3 omkring punktet.
      for (let i = 0; i < w * h; i++) {
        const px = i % w;
        if (fig[i] || px === 0 || px === w - 1 || i < w || i >= w * h - w) { if (!fig[i]) d[i * 4 + 3] = 0; continue; }
        let s = 0;
        for (const j of [i - w - 1, i - w, i - w + 1, i - 1, i + 1, i + w - 1, i + w, i + w + 1]) s += fig[j];
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255;
        d[i * 4 + 3] = Math.round(255 * s / 9);
      }
      x.putImageData(billede, 0, 0);
      const bw = x1 - x0 + 3;
      const bh = y1 - y0 + 3;
      const s = Math.min(1, bredde / bw);
      const ud = document.createElement('canvas');
      ud.width = Math.round(bw * s);
      ud.height = Math.round(bh * s);
      const ux = ud.getContext('2d');
      ux.imageSmoothingQuality = 'high';
      ux.drawImage(c, x0 - 1, y0 - 1, bw, bh, 0, 0, ud.width, ud.height);
      ok(ud.toDataURL('image/png'));
    };
    img.src = kilde;
  });
}

async function main() {
  const laerere = laesArgumenter(process.argv.slice(2));
  const kode = ['tegn.js', 'laer.js', 'lektioner.js'].map((f) => fs.readFileSync(path.join(ROD, f), 'utf8'));
  const { webkit } = hentPlaywright();
  const browser = await webkit.launch();
  try {
    const side = await browser.newPage();
    await side.setContent('<!doctype html><html><body></body></html>');
    for (const k of kode) await side.addScriptTag({ content: k });
    const lektioner = await side.evaluate(() => self.LEKTIONER.map((l) => ({ id: l.id, billede: l.billede })));
    if (!lektioner.length) throw new Error('lektioner.js har ingen lektioner');
    for (const l of lektioner) {
      const url = await side.evaluate(([id, b]) => {
        const c = document.createElement('canvas');
        c.width = b; c.height = Math.round(b * 0.8);
        Laer.tegnMaal(c, self.LEKTIONER.find((x) => x.id === id));
        return c.toDataURL('image/png');
      }, [l.id, MAAL_BREDDE]);
      skrivPng(path.join(ROD, l.billede), url);
    }
    for (const [tema, sti] of Object.entries(laerere)) {
      const kilde = 'data:image/png;base64,' + fs.readFileSync(sti).toString('base64');
      const url = await side.evaluate(`(${klistermaerke.toString()})(${JSON.stringify(kilde)}, ${LAERER_BREDDE})`);
      skrivPng(path.join(ROD, 'billeder', 'laerer-' + tema + '.png'), url);
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => { console.error('✗ ' + e.message); process.exit(1); });
