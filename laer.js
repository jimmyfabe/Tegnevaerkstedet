// laer.js — «Tegn med mig»: guiden (lektionens streg tegnes for barnet, før det selv tegner), spanden, der fylder
// inden for barnets egne streger, filmen af barnets tegning, miniaturer og stemmen. Lektionerne står i lektioner.js
// (skrevet af vaerktoej/lav-lektioner.js). De rene funktioner (omraade, udvid, mal, fraNoegle, somStreger) testes i
// Node (test/test-laer.js); resten kræver en browser (canvas, SVG, tale).
(function (rod) {
  'use strict';
  const W = 1000;                     // lektionernes koordinater: 0–1000 × 0–800 (som motiverne)
  const H = 800;
  const N = W * H;
  const BLAEK = '#3b2a1d';            // barnets streg og lektionens streg på mål-billedet
  const STREG = 10;                   // barnets pensel i lektionerne (enheder)
  const GRAENSE = 12;                 // så tykke er lektionens usynlige streger i spandens grænse
  const SOEG = 16;                    // et tryk på en streg fylder det nærmeste frie punkt inden for så mange enheder
  const UDVID = 8;                    // fyldet kryber så langt ind under stregerne, så der ingen hvid kant er
  const NOEGLE_RE = /^p(\d{1,6})$/;
  const roligt = () => !!(rod.matchMedia && rod.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- rene funktioner ----------

  // Området, punktet (x0, y0) ligger i, på grænsen g (Uint8Array W×H, 1 = streg): scanline-fyld. Ligger punktet på en
  // streg, bruges det nærmeste frie punkt inden for SOEG. Svarer { m, n, min } (m[i] = 1 i området, n = antal punkter,
  // min = områdets mindste indeks: dets faste nøgle, så samme område altid får samme nøgle) eller null.
  function omraade(g, x0, y0) {
    if (!ArrayBuffer.isView(g) || g.length !== N ||!Number.isFinite(x0) || !Number.isFinite(y0)) return null;
    x0 = Math.max(0, Math.min(W - 1, Math.round(x0)));
    y0 = Math.max(0, Math.min(H - 1, Math.round(y0)));
    let s = y0 * W + x0;
    if (g[s]) {
      s = -1;
      for (let r = 1; r <= SOEG && s < 0; r++) {
        for (let dy = -r; dy <= r && s < 0; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            const x = x0 + dx;
            const y = y0 + dy;
            if (x >= 0 && y >= 0 && x < W && y < H && !g[y * W + x]) { s = y * W + x; break; }
          }
        }
      }
      if (s < 0) return null;
    }
    const m = new Uint8Array(N);
    const stak = [s];
    let n = 0;
    let min = s;
    while (stak.length) {
      const i = stak.pop();
      if (m[i]) continue;
      const y = (i / W) | 0;
      const raekke = y * W;
      let a = i;
      let b = i;
      while (a > raekke && !g[a - 1] && !m[a - 1]) a--;
      while (b < raekke + W - 1 && !g[b + 1] && !m[b + 1]) b++;
      if (a < min) min = a;
      let op = false;
      let ned = false;
      for (let j = a; j <= b; j++) {
        m[j] = 1;
        n++;
        if (y > 0) {
          const u = j - W;
          const fri = !g[u] && !m[u];
          if (fri && !op) { stak.push(u); op = true; } else if (!fri) op = false;
        }
        if (y < H - 1) {
          const d = j + W;
          const fri = !g[d] && !m[d];
          if (fri && !ned) { stak.push(d); ned = true; } else if (!fri) ned = false;
        }
      }
    }
    return { m, n, min };
  }

  // Lader området krybe `gange` punkter ind under stregerne (m[i] = 2 for de nye punkter).
  function udvid(m, g, gange) {
    let kant = [];
    for (let i = 0; i < N; i++) {
      if (m[i] !== 1) continue;
      const x = i % W;
      if ((x > 0 && g[i - 1] && !m[i - 1]) || (x < W - 1 && g[i + 1] && !m[i + 1]) ||
        (i >= W && g[i - W] && !m[i - W]) || (i < N - W && g[i + W] && !m[i + W])) kant.push(i);
    }
    for (let k = 0; k < gange && kant.length; k++) {
      const ny = [];
      for (const i of kant) {
        const x = i % W;
        for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
          if (j < 0 || j >= N || m[j] || !g[j]) continue;
          m[j] = 2;
          ny.push(j);
        }
      }
      kant = ny;
    }
  }

  // Maler området m i billeddata (RGBA, W×H) med farven '#rrggbb'; null gør området gennemsigtigt.
  function mal(data, m, farve) {
    const r = farve ? parseInt(farve.slice(1, 3), 16) : 0;
    const gr = farve ? parseInt(farve.slice(3, 5), 16) : 0;
    const b = farve ? parseInt(farve.slice(5, 7), 16) : 0;
    const a = farve ? 255 : 0;
    for (let i = 0; i < m.length; i++) {
      if (!m[i]) continue;
      const k = i * 4;
      data[k] = r; data[k + 1] = gr; data[k + 2] = b; data[k + 3] = a;
    }
  }

  // En felt-nøgle («p» + områdets mindste indeks) som punkt [x, y], eller null, hvis nøglen ikke er vores.
  function fraNoegle(k) {
    const r = NOEGLE_RE.exec(String(k));
    if (!r) return null;
    const i = Number(r[1]);
    return i < N ? [i % W, (i / W) | 0] : null;
  }

  // Lektionens første `til` trin som linjer: [{ p: [[x, y] …], prik: r|0 }] (en lukket sti slutter i sit startpunkt).
  function linjer(lek, til) {
    const ud = [];
    for (const t of lek.trin.slice(0, til == null ? lek.trin.length : til)) {
      for (const c of t.cirkler) ud.push({ p: [[c[0], c[1]]], prik: c[2] });
      for (const s of t.streger) ud.push({ p: s.z ? s.p.concat([s.p[0]]) : s.p, prik: 0 });
    }
    return ud;
  }

  // ---------- tegning på canvas ----------

  // Tegner de første n punkter af en linje (lige stykker: lektionernes figurer har hjørner) i enheder (0–1000).
  function tegnLinje(ctx, l, n, bredde, farve) {
    const p = l.p;
    const k = Math.min(n == null ? p.length : n, p.length);
    if (k < 1) return;
    ctx.fillStyle = ctx.strokeStyle = farve || BLAEK;
    ctx.beginPath();
    if (l.prik) { ctx.arc(p[0][0], p[0][1], l.prik, 0, Math.PI * 2); ctx.fill(); return; }
    ctx.lineWidth = bredde;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 1; i < k; i++) ctx.lineTo(p[i][0], p[i][1]);
    if (k === 1) ctx.lineTo(p[0][0] + 0.1, p[0][1]);
    ctx.stroke();
  }
  function nytCanvas(w, h) {
    const c = rod.document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Spandens grænse: lektionens streger (usynlige, GRAENSE tykke) + barnets streger. Uint8Array W×H, 1 = streg.
  function lavGraense(lek, streger) {
    const ctx = nytCanvas(W, H).getContext('2d');
    if (streger && streger.length) rod.Tegn.tegnAlle(ctx, streger);
    for (const l of linjer(lek)) tegnLinje(ctx, l, null, GRAENSE, '#000000');
    const d = ctx.getImageData(0, 0, W, H).data;
    const g = new Uint8Array(N);
    for (let i = 0; i < N; i++) g[i] = d[i * 4 + 3] > 40 ? 1 : 0;
    return g;
  }

  // Spanden for én tegning. canvas (W×H) viser fyldet; fyld(x, y, farve) svarer områdets nøgle (eller null), saet(nøgle,
  // farve|null) farver et kendt område igen (fortryd), afspil(felter) farver alle gemte felter.
  function lavFyld(lek, streger) {
    const g = lavGraense(lek, streger);
    const canvas = nytCanvas(W, H);
    const ctx = canvas.getContext('2d');
    const billede = ctx.createImageData(W, H);
    function farv(x, y, farve) {
      const o = omraade(g, x, y);
      if (!o) return null;
      udvid(o.m, g, UDVID);
      mal(billede.data, o.m, farve);
      return 'p' + o.min;
    }
    const vis = () => ctx.putImageData(billede, 0, 0);
    return {
      canvas,
      fyld(x, y, farve) { const k = farv(x, y, farve); if (k) vis(); return k; },
      saet(k, farve) { const p = fraNoegle(k); if (p) { farv(p[0], p[1], farve || null); vis(); } },
      afspil(felter) {
        for (const [k, f] of Object.entries(felter || {})) { const p = fraNoegle(k); if (p) farv(p[0], p[1], f); }
        vis();
      },
    };
  }

  // Mål-billedet: lektionen farvet efter dens målpunkter, på et canvas i vilkårlig størrelse (bruges af
  // vaerktoej/lav-billeder.js til lektioner/<id>.png). Gennemsigtig baggrund.
  function tegnMaal(canvas, lek) {
    const g = lavGraense(lek, null);
    const fyld = nytCanvas(W, H);
    const fctx = fyld.getContext('2d');
    const billede = fctx.createImageData(W, H);
    if (lek.maal.inde) {
      const ude = omraade(g, 2, 2);
      const ind = new Uint8Array(N);
      for (let i = 0; i < N; i++) if (!ude || !ude.m[i]) ind[i] = 1;
      mal(billede.data, ind, lek.maal.inde);
    }
    for (const [x, y, f] of lek.maal.froe) {
      const o = omraade(g, x, y);
      if (!o || o.n > N / 2) continue;      // et punkt uden for figuren må ikke farve hele papiret
      udvid(o.m, g, UDVID);
      mal(billede.data, o.m, f);
    }
    fctx.putImageData(billede, 0, 0);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(fyld, 0, 0, canvas.width, canvas.height);
    const s = canvas.width / W;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    for (const l of linjer(lek)) tegnLinje(ctx, l, null, 12, BLAEK);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- guiden ----------

  // Et forløb, der kan stoppes: f(t) kaldes med t fra 0 til 1 (blød start og slutning) over ms millisekunder.
  function lavUr() {
    let nr = 0;
    return {
      stop() { nr++; },
      ny() { return ++nr; },
      aktiv(id) { return id === nr; },
      tween(ms, f, id) {
        return new Promise((ok) => {
          if (roligt() || ms <= 0) { f(1); ok(); return; }
          const t0 = rod.performance.now();
          const skridt = () => {
            if (id !== nr) { ok(); return; }
            const t = Math.min(1, Math.max(0, (rod.performance.now() - t0) / ms));
            f(t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
            if (t < 1) rod.requestAnimationFrame(skridt); else ok();
          };
          skridt();
        });
      },
      vent(ms, id) { return new Promise((ok) => setTimeout(ok, roligt() || id !== nr ? 0 : ms)); },
    };
  }

  const svgEl = (navn, attrs) => rod.Tegn.svgEl(navn, attrs);
  const sti = (s) => 'M' + s.p.map((q) => q[0] + ' ' + q[1]).join(' L') + (s.z ? ' Z' : '');
  function trinGruppe(t, klasse) {
    const g = svgEl('g', { class: klasse });
    for (const s of t.streger) g.appendChild(svgEl('path', { d: sti(s) }));
    for (const c of t.cirkler) g.appendChild(svgEl('circle', { cx: c[0], cy: c[1], r: c[2], 'data-r': c[2] }));
    return g;
  }

  // Guiden over papiret: de tidligere trin svagt, det aktuelle trin klart. spil() tegner det aktuelle trin to gange
  // med en farveblyant-spids fra den grønne startprik, så barnet ser, hvor stregen begynder og går hen.
  function lavGuide(lek, paaPapir) {
    const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'lag guide' + (paaPapir ? ' paa-papir' : ''),
      'aria-hidden': 'true' });
    const ur = lavUr();
    let gruppe = null;
    let spids = null;
    function vis(trin) {
      ur.stop();
      svg.replaceChildren();
      lek.trin.slice(0, trin).forEach((t) => svg.appendChild(trinGruppe(t, 'foer')));
      const t = lek.trin[trin];
      if (!t) { gruppe = null; return; }
      gruppe = trinGruppe(t, 'nu');
      svg.appendChild(gruppe);
      const start = t.streger.length ? t.streger[0].p[0] : t.cirkler[0];
      svg.appendChild(svgEl('circle', { class: 'startprik', cx: start[0], cy: start[1], r: 16 }));
      spids = svgEl('circle', { class: 'spids', cx: -50, cy: -50, r: 13 });
      svg.appendChild(spids);
    }
    function spil() {
      const id = ur.ny();
      const g = gruppe;
      if (!g) return Promise.resolve();
      g.classList.remove('lys');
      if (roligt()) return Promise.resolve();      // uden bevægelse: trinet står bare klart (intet blink)
      const dele = Array.from(g.children);
      const nulstil = () => {
        for (const d of dele) {
          if (d.tagName.toLowerCase() === 'path') {
            const L = d.getTotalLength();
            d.style.strokeDasharray = L + ' ' + L;
            d.style.strokeDashoffset = String(L);
          } else d.setAttribute('r', '0');
        }
      };
      const tegnDel = (d) => {
        if (d.tagName.toLowerCase() !== 'path') {
          const r = Number(d.getAttribute('data-r'));
          return ur.tween(380, (t) => d.setAttribute('r', String(r * t)), id);
        }
        const L = d.getTotalLength();
        return ur.tween(Math.max(500, Math.min(1700, L * 2.4)), (t) => {
          d.style.strokeDashoffset = String(L * (1 - t));
          const q = d.getPointAtLength(L * t);
          spids.setAttribute('cx', q.x);
          spids.setAttribute('cy', q.y);
        }, id);
      };
      const gang = (nr) => {
        nulstil();
        let kaede = ur.vent(nr ? 500 : 350, id);
        for (const d of dele) kaede = kaede.then(() => (ur.aktiv(id) ? tegnDel(d) : null));
        return kaede.then(() => { spids.setAttribute('cx', -50); return ur.vent(650, id); });
      };
      return gang(0).then(() => (ur.aktiv(id) ? gang(1) : null)).then(() => {
        if (!ur.aktiv(id)) return;
        for (const d of dele) if (d.tagName.toLowerCase() === 'path') { d.style.strokeDasharray = ''; d.style.strokeDashoffset = ''; }
        if (!paaPapir) g.classList.add('lys');
      });
    }
    return { svg, vis, spil, stop: () => ur.stop() };
  }

  // Lektionens streger svagt (under barnets egne streger, når der farves).
  function svagGuide(lek) {
    const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'lag guide', 'aria-hidden': 'true' });
    lek.trin.forEach((t) => svg.appendChild(trinGruppe(t, 'svag')));
    return svg;
  }

  // ---------- filmen ----------

  // Lektionens streger som barnets (til filmen, når der blev tegnet på papir).
  function somStreger(lek) {
    return linjer(lek).map((l) => ({ vaerktoej: 'pensel', farve: BLAEK, bredde: l.prik ? l.prik * 2 : STREG,
      pkt: [].concat(...l.p.map((q) => [q[0], q[1], 0.5])) }));
  }

  // Filmen: stregerne tegnes igen, punkt for punkt (4,2 s), og så toner fyldet frem (0,9 s). Svarer { stop }.
  function spilFilm(canvas, streger, fyld) {
    const ur = lavUr();
    const id = ur.ny();
    const ctx = canvas.getContext('2d');
    const total = streger.reduce((a, s) => a + s.pkt.length / 3, 0) || 1;
    const billede = (n, alfa) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (fyld && alfa > 0) {
        ctx.globalAlpha = alfa;
        ctx.drawImage(fyld, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      let rest = n;
      for (const s of streger) {
        if (rest <= 0) break;
        const k = Math.min(s.pkt.length / 3, rest);
        rod.Tegn.lavStregTegner(ctx, k * 3 === s.pkt.length ? s : Object.assign({}, s, { pkt: s.pkt.slice(0, k * 3) })).afslut();
        rest -= k;
      }
    };
    ur.tween(4200, (t) => billede(Math.ceil(t * total), 0), id)
      .then(() => (ur.aktiv(id) ? ur.tween(900, (t) => billede(total, t), id) : null));
    return { stop: () => ur.stop() };
  }

  // ---------- miniaturer ----------

  let miniKoe = Promise.resolve();
  // En lektionstegning som lille billede (fyld + barnets streger) i et <img> med en blob-URL. Én ad gangen.
  function lavMini(lek, rec, vedFejl) {
    const boks = rod.document.createElement('div');
    boks.className = 'mini';
    const img = rod.document.createElement('img');
    img.className = 'lag';
    img.alt = '';
    boks.appendChild(img);
    const job = miniKoe.then(() => new Promise((ok, nej) => {
      const c = nytCanvas(500, 400);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fffdf7';
      ctx.fillRect(0, 0, 500, 400);
      if (Object.keys(rec.felter || {}).length) {
        const f = lavFyld(lek, rec.streger);
        f.afspil(rec.felter);
        ctx.drawImage(f.canvas, 0, 0, 500, 400);
      }
      for (const s of rec.streger || []) rod.Tegn.lavStregTegner(ctx, s).afslut();
      c.toBlob((b) => (b ? ok(rod.URL.createObjectURL(b)) : nej(new Error('Miniaturen kunne ikke laves'))), 'image/png');
    }));
    miniKoe = job.then(null, () => null);
    job.then((url) => {
      img.onload = () => rod.URL.revokeObjectURL(url);
      img.onerror = () => { rod.URL.revokeObjectURL(url); if (vedFejl) vedFejl(new Error('Miniaturen kunne ikke vises')); };
      img.src = url;
    }, (e) => { if (vedFejl) vedFejl(e); });
    return boks;
  }

  // ---------- stemmen ----------

  // Læreren siger replikken med iPad'ens danske stemme (Røst kommer senere). Uden tale står teksten i boblen.
  let stemme = null;
  function findStemme() {
    try {
      stemme = rod.speechSynthesis.getVoices().filter((v) => /^da/i.test(v.lang))[0] || null;
    } catch (e) { stemme = null; }
  }
  if (rod.speechSynthesis) {
    findStemme();
    try { rod.speechSynthesis.addEventListener('voiceschanged', findStemme); } catch (e) { /* ældre browser: ingen stemmeskift */ }
  }
  // Fejler talen (ingen stemme, lyden er optaget …), får vedFejl det; replikken står i boblen. Det er ikke en fejl, at vi
  // selv afbryder den forrige replik (cancel), eller at enheden ikke vil tale før barnets første tryk (fx velkomsten).
  const IKKE_FEJL = ['interrupted', 'canceled', 'not-allowed'];
  function sig(tekst, vedFejl) {
    if (!rod.speechSynthesis || !rod.SpeechSynthesisUtterance || !tekst) return;
    const meld = (e) => { if (vedFejl) vedFejl(e); };
    try {
      rod.speechSynthesis.cancel();
      const u = new rod.SpeechSynthesisUtterance(tekst);
      u.lang = 'da-DK';
      if (stemme) u.voice = stemme;
      u.rate = 0.92;
      u.pitch = 1.15;
      u.onerror = (e) => {
        // Uden fejlkode (nogle browsere) er der intet at sige til den voksne: «(undefined)» hjælper ingen (L-6).
        if (!e || !e.error || IKKE_FEJL.includes(e.error)) return;
        meld(new Error('Læreren kunne ikke tale (' + e.error + '). Replikken står i boblen.'));
      };
      rod.speechSynthesis.speak(u);
    } catch (e) { meld(e); }
  }
  function tie() { try { if (rod.speechSynthesis) rod.speechSynthesis.cancel(); } catch (e) { /* intet at stoppe */ } }

  rod.Laer = { W, H, N, BLAEK, STREG, omraade, udvid, mal, fraNoegle, linjer, somStreger, lavGraense, lavFyld, tegnMaal,
    lavGuide, svagGuide, spilFilm, lavMini, sig, tie };
})(typeof self !== 'undefined' ? self : this);
