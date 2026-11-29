#!/usr/bin/env node
// Tegner de geometriske lektioner (regnbue, krone, vulkan) som lektioner/<id>.svg ud fra ren geometri: buer, skyer,
// cirkler og zigzag som korte, lige linjestykker (lektionsformatet kender kun M/L/Z og sorte prikker).
// SVG'erne er kilden: kør kun dette, når figurerne skal ændres, og derefter node vaerktoej/lav-lektioner.js.
//   node vaerktoej/lav-geometri.js
'use strict';
const fs = require('fs');
const path = require('path');

const MAPPE = path.join(__dirname, '..', 'lektioner');
const r1 = (v) => Math.round(v * 10) / 10;

// ---------- figurer (punktlister) ----------
function bue(cx, cy, r, fra, til, skridt) {
  const n = Math.max(2, Math.ceil(Math.abs(til - fra) / (skridt || 4)));
  const p = [];
  for (let i = 0; i <= n; i++) {
    const v = (fra + (til - fra) * i / n) * Math.PI / 180;
    p.push([cx + r * Math.cos(v), cy + r * Math.sin(v)]);
  }
  return p;
}
const cirkel = (cx, cy, r) => bue(cx, cy, r, -90, 270, 360 / Math.max(24, Math.round(r / 2))).slice(0, -1);
function ellipse(cx, cy, rx, ry) {
  const p = [];
  for (let i = 0; i < 36; i++) { const v = i * Math.PI / 18; p.push([cx + rx * Math.cos(v), cy + ry * Math.sin(v)]); }
  return p;
}
// En sky: en ellipse med bløde buler foroven og en næsten flad bund. Starter i venstre side.
function sky(cx, cy, a, b) {
  const p = [];
  for (let i = 0; i < 120; i++) {
    const v = Math.PI + i * 2 * Math.PI / 120;
    const vaegt = Math.min(1, Math.max(0, (0.25 - Math.sin(v)) / 0.5));
    const f = 1 + vaegt * 0.16 * Math.abs(Math.sin(2.5 * (v - Math.PI)));
    p.push([cx + a * Math.cos(v) * f, cy + b * Math.sin(v) * (Math.sin(v) > 0 ? 0.7 : f)]);
  }
  return p;
}
function hjerte(cx, cy, s) {
  const p = [];
  for (let i = 0; i < 48; i++) {
    const t = Math.PI + i * 2 * Math.PI / 48;   // starter i spidsen forneden og går op ad venstre side
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    p.push([cx + x * s, cy - y * s]);
  }
  return p;
}
// Ligger punktet inden for polygonen? (lige-ulige-reglen)
function inde(q, poly) {
  let ind = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > q[1]) !== (yj > q[1]) && q[0] < (xj - xi) * (q[1] - yi) / (yj - yi) + xi) ind = !ind;
  }
  return ind;
}
// Buen klippes, hvor den rammer en af skyerne: den skal stoppe på skyens kant, ikke fortsætte ind i skyen.
function klip(p, skyer) {
  let a = 0;
  let b = p.length - 1;
  while (a < b && skyer.some((s) => inde(p[a], s))) a++;
  while (b > a && skyer.some((s) => inde(p[b], s))) b--;
  return p.slice(Math.max(0, a - 1), Math.min(p.length, b + 2));
}

// ---------- SVG ----------
const sti = (p, lukket) => '<path d="M' + p.map((q) => r1(q[0]) + ' ' + r1(q[1])).join(' L') + (lukket ? ' Z' : '') + '"/>';
function svg(info, trin, maal) {
  const kant = (s) => s.replace(/"/g, '&quot;');
  const linjer = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 800" data-navn="' + kant(info.navn) +
    '" data-tema="' + info.tema + '" data-niveau="' + info.niveau + '"\n  data-farv="' + kant(info.farv) + '">'];
  for (const t of trin) linjer.push('  <g class="trin" data-replik="' + kant(t.replik) + '">' + t.figurer.join('') + '</g>');
  linjer.push('  <g class="maal"' + (maal.inde ? ' data-inde="' + maal.inde + '"' : '') + '>' +
    maal.froe.map(([x, y, f]) => '<circle cx="' + x + '" cy="' + y + '" r="6" fill="' + f + '"/>').join('') + '</g>');
  linjer.push('</svg>');
  return linjer.join('\n') + '\n';
}

// ---------- lektionerne ----------
function regnbue() {
  const skyV = sky(250, 640, 150, 85);
  const skyH = sky(750, 640, 150, 85);
  const buer = [340, 280, 220, 160].map((r) => klip(bue(500, 600, r, 180, 360, 3), [skyV, skyH]));
  const straaler = [];
  for (let i = 0; i < 8; i++) {
    const v = i * Math.PI / 4;
    straaler.push(sti([[860 + 74 * Math.cos(v), 140 + 74 * Math.sin(v)], [860 + 108 * Math.cos(v), 140 + 108 * Math.sin(v)]]));
  }
  return svg({ navn: 'Regnbue', tema: 'enhjorning', niveau: 1, farv: 'Nu må du farve din regnbue.' }, [
    { replik: 'Først en stor bue. Som en bro!', figurer: [sti(buer[0])] },
    { replik: 'Nu en bue lige under.', figurer: [sti(buer[1])] },
    { replik: 'To buer mere. Mindre og mindre.', figurer: [sti(buer[2]), sti(buer[3])] },
    { replik: 'En blød sky for enden af buerne.', figurer: [sti(skyV, true)] },
    { replik: 'Og en sky i den anden ende.', figurer: [sti(skyH, true)] },
    { replik: 'Til sidst en sol med stråler.', figurer: [sti(cirkel(860, 140, 55), true)].concat(straaler) },
  ], { froe: [[500, 290, '#ff8787'], [500, 350, '#ffd43b'], [500, 410, '#74c0fc'], [250, 650, '#ffffff'],
    [750, 650, '#ffffff'], [860, 140, '#ffd43b']] });
}

function krone() {
  const baand = [[240, 540], [760, 540], [760, 640], [740, 660], [260, 660], [240, 640]];
  const takker = [[240, 540], [240, 290], [370, 430], [500, 240], [630, 430], [760, 290], [760, 540]];
  const rude = (cx, cy, s) => [[cx, cy - s], [cx + s, cy], [cx, cy + s], [cx - s, cy]];
  return svg({ navn: 'Krone', tema: 'enhjorning', niveau: 1, farv: 'Nu må du farve din krone.' }, [
    { replik: 'Først en lang firkant. Det er kronens bånd.', figurer: [sti(baand, true)] },
    { replik: 'Nu tre spidser. Op og ned, op og ned!', figurer: [sti(takker)] },
    { replik: 'Små kugler på spidserne.', figurer: [sti(cirkel(240, 262, 28), true), sti(cirkel(500, 212, 28), true),
      sti(cirkel(760, 262, 28), true)] },
    { replik: 'Tre ædelsten på båndet.', figurer: [sti(rude(370, 600, 32), true), sti(cirkel(500, 600, 30), true),
      sti(rude(630, 600, 32), true)] },
    { replik: 'Til sidst et hjerte midt på kronen.', figurer: [sti(hjerte(500, 450, 3.6), true)] },
  ], { froe: [[320, 480, '#ffd43b'], [300, 600, '#ffa94d'], [240, 262, '#faa2c1'], [500, 212, '#faa2c1'],
    [760, 262, '#faa2c1'], [370, 600, '#b197fc'], [500, 600, '#74c0fc'], [630, 600, '#b197fc'], [500, 445, '#ff8787']] });
}

function vulkan() {
  const venstre = [[110, 690], [170, 610], [240, 500], [300, 400], [350, 320], [390, 270]];
  const kant = [[390, 270], [440, 288], [500, 294], [560, 288], [610, 270]];
  const hoejre = [[610, 270], [650, 320], [700, 400], [760, 500], [830, 610], [890, 690]];
  const bjerg = venstre.concat(kant.slice(1), hoejre.slice(1));
  const lava = [[390, 270], [405, 330], [425, 365], [448, 338], [468, 392], [500, 420], [528, 384], [548, 342],
    [572, 372], [594, 326], [610, 270]];
  return svg({ navn: 'Vulkan', tema: 'dino', niveau: 1, farv: 'Nu må du farve din vulkan.' }, [
    { replik: 'Først et stort bjerg. Fladt på toppen.', figurer: [sti(bjerg)] },
    { replik: 'En lang streg under. Det er jorden.', figurer: [sti([[60, 690], [940, 690]])] },
    { replik: 'Nu lava, der løber ned. Bølget!', figurer: [sti(lava)] },
    { replik: 'Røg! Tre runde skyer.', figurer: [sti(cirkel(455, 205, 45), true), sti(cirkel(545, 150, 52), true),
      sti(cirkel(470, 80, 38), true)] },
    { replik: 'Til sidst nogle sten på bjerget.', figurer: [sti(ellipse(300, 600, 40, 24), true),
      sti(ellipse(680, 560, 36, 22), true), sti(ellipse(560, 640, 30, 18), true)] },
  ], { froe: [[500, 560, '#c49a6c'], [500, 350, '#ff8787'], [455, 205, '#ffffff'], [545, 150, '#ffffff'],
    [470, 80, '#ffffff'], [300, 600, '#ced4da'], [680, 560, '#ced4da'], [560, 640, '#ced4da']] });
}

for (const [id, lav] of [['regnbue', regnbue], ['krone', krone], ['vulkan', vulkan]]) {
  const fil = path.join(MAPPE, id + '.svg');
  fs.writeFileSync(fil, lav());
  console.log('Skrev lektioner/' + id + '.svg');
}
