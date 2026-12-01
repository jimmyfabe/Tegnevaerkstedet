// tegn.js — tegnemotoren: henter og renser motivernes SVG'er, bygger lagene (fyld · pensel · omrids), tegner streger
// på canvas og tager imod fingeren/blyanten. Ingen skærme her — dem har app.js. Formatet står i docs/MOTIV-FORMAT.md.
(function (rod) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const BREDDE = 1000;                       // motivets koordinater: 0–1000 × 0–800
  const HOEJDE = 800;
  const FIGURER = new Set(['path', 'circle', 'ellipse', 'rect', 'polygon', 'polyline', 'line']);
  const GEOMETRI = ['d', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'points', 'x1', 'y1', 'x2', 'y2',
    'transform'];
  const MIN_AFSTAND2 = 1.5 * 1.5;            // punkter tættere end 1,5 enheder på det forrige gemmes ikke
  const HAANDFLADE_MS = 1000;                // fingeren tegner ikke så længe efter sidste blyant-hændelse
  const TRYK_RADIUS = 15;                    // et viskelæder-tryk må ryste så langt fra startpunktet (enheder) …
  const TRYK_MS = 400;                       // … og vare så længe; ellers er det en streg
  const ANDEN_FINGER_MS = 150;               // to fingre så tæt = håndflade eller flere fingre: intet tegnes
  const NUMMER = '[-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][-+]?\\d+)?';

  function rund(v, dec) { const f = Math.pow(10, dec); return Math.round(v * f) / f; }
  function klem(v, a, b) { return v < a ? a : v > b ? b : v; }

  function svgEl(navn, attrs) {
    const e = document.createElementNS(NS, navn);
    if (attrs) for (const k of Object.keys(attrs)) e.setAttribute(k, attrs[k]);
    return e;
  }

  // ---------- motiver ----------

  // Kopierer kun tilladte elementer og geometri-attributter (aldrig id, style, href, on…), så en motivfil ikke kan
  // bære andet end former ind på siden.
  function rensNode(kilde) {
    const navn = kilde.localName;
    if (navn !== 'g' && !FIGURER.has(navn)) return null;
    const ny = svgEl(navn);
    for (const a of GEOMETRI) if (kilde.hasAttribute(a)) ny.setAttribute(a, kilde.getAttribute(a));
    if (navn === 'g') for (const b of kilde.children) { const r = rensNode(b); if (r) ny.appendChild(r); }
    return ny;
  }

  function boernAf(gruppe) {
    const ud = [];
    if (gruppe) for (const b of gruppe.children) { const r = rensNode(b); if (r) ud.push(r); }
    return ud;
  }

  const motivCache = new Map();
  // Et net, der hænger (fx et svagt wifi), må ikke lade barnet vente for evigt på et motiv: efter HENT_MS gives op.
  // Uret dækker både svaret og kroppen (L-a): headers kan komme, mens kroppen går i stå.
  const HENT_MS = 10000;
  function hentTekst(fil) {
    const hent = (valg) => fetch(fil, valg).then((s) => (s.ok ? s.text() : Promise.reject(new Error('HTTP ' + s.status))));
    if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
      return hent({ signal: AbortSignal.timeout(HENT_MS) });
    }
    // Ældre Safari uden AbortSignal.timeout: et kapløb mod uret (hentningen selv afbrydes ikke, men svaret ignoreres).
    let ur = null;
    const forSent = new Promise((ok, nej) => { ur = setTimeout(() => nej(new Error('ingen svar efter ' + HENT_MS + ' ms')), HENT_MS); });
    return Promise.race([hent(), forSent]).finally(() => clearTimeout(ur));
  }

  // info = et element fra MOTIVER.farvelaeg/trin ({ id, fil, niveau, … }). Returnerer
  // { id, niveau, felter: [{ id, node }], streger: [node], sort: [node], trin: [{ noder: [node], sort }] }.
  function hentMotiv(info) {
    if (!info || typeof info.fil !== 'string') return Promise.reject(new Error('hentMotiv: motivet mangler en fil'));
    if (motivCache.has(info.fil)) return motivCache.get(info.fil);
    const loefte = (async () => {
      // Uden net (efter at iOS har ryddet cachen), ved en 404 eller uden svar efter HENT_MS får den voksne én dansk
      // tekst med et råd, der hjælper; filnavnet og årsagen står kun i konsollen (ui-F6).
      const ikkeHentet = (aarsag) => {
        console.error('Motivet ' + info.fil + ' kunne ikke hentes:', aarsag);
        return new Error('Et billede kunne ikke hentes. Tjek nettet, og åbn appen igen.');
      };
      let tekst;
      try { tekst = await hentTekst(info.fil); } catch (e) { throw ikkeHentet(e); }
      const doc = new DOMParser().parseFromString(tekst, 'image/svg+xml');
      const svg = doc.documentElement;
      if (!svg || svg.localName !== 'svg' || doc.getElementsByTagName('parsererror').length) {
        throw new Error('Motivet ' + info.fil + ' er ikke gyldig SVG');
      }
      const felterG = svg.querySelector('#felter');
      const felter = [];
      if (felterG) {
        for (const b of felterG.children) {
          const node = rensNode(b);
          const id = b.getAttribute('id');
          if (node && id) felter.push({ id, node });
        }
      }
      const trin = [...svg.children].filter((g) => g.localName === 'g' && g.classList.contains('trin'))
        .map((g) => ({ noder: boernAf(g), sort: g.classList.contains('sort') }));
      return {
        id: info.id, niveau: Number(svg.getAttribute('data-niveau')) || info.niveau || 1,
        felter, streger: boernAf(svg.querySelector('#streger')), sort: boernAf(svg.querySelector('#sort')), trin,
      };
    })();
    motivCache.set(info.fil, loefte);
    // En fejlet hentning glemmes, så næste forsøg prøver igen. Fejlen går stadig videre til kalderen via «loefte».
    loefte.then(null, () => motivCache.delete(info.fil));
    return loefte;
  }

  // ---------- lagene ----------

  // Nederste lag: felterne som farveflader. medBaggrund = hvidt papir bag (til miniaturer).
  function fyldLag(motiv, felter, medBaggrund) {
    const svg = svgEl('svg', { viewBox: '0 0 ' + BREDDE + ' ' + HOEJDE, class: 'lag lag-fyld', 'aria-hidden': 'true',
      focusable: 'false' });
    if (medBaggrund) svg.appendChild(svgEl('rect', { x: 0, y: 0, width: BREDDE, height: HOEJDE, fill: '#ffffff' }));
    for (const f of motiv.felter) {
      const n = f.node.cloneNode(true);
      n.setAttribute('data-felt', f.id);
      n.setAttribute('fill', (felter && felter[f.id]) || '#ffffff');
      svg.appendChild(n);
    }
    return svg;
  }

  function farvFelt(fyldSvg, id, farve) {
    for (const n of fyldSvg.querySelectorAll('[data-felt]')) {
      if (n.getAttribute('data-felt') === id) { n.setAttribute('fill', farve || '#ffffff'); return true; }
    }
    return false;
  }

  // Øverste lag: felternes omrids + åbne streger + små sorte flader. Fanger aldrig tryk (CSS: pointer-events none).
  function stregLag(motiv) {
    const svg = svgEl('svg', { viewBox: '0 0 ' + BREDDE + ' ' + HOEJDE, 'aria-hidden': 'true', focusable: 'false',
      class: 'lag lag-streg' + (motiv.niveau >= 3 ? ' n3' : '') });
    const omrids = svgEl('g', { class: 'omrids' });
    for (const f of motiv.felter) omrids.appendChild(f.node.cloneNode(true));
    svg.appendChild(omrids);
    const linjer = svgEl('g', { class: 'linjer' });
    for (const n of motiv.streger) linjer.appendChild(n.cloneNode(true));
    svg.appendChild(linjer);
    const sort = svgEl('g', { class: 'sort' });
    for (const n of motiv.sort) sort.appendChild(n.cloneNode(true));
    svg.appendChild(sort);
    return svg;
  }

  // Det øverste felt under et punkt på skærmen. elementsFromPoint giver alle lag (også under canvas'et), øverst først.
  function feltVed(fyldSvg, klientX, klientY) {
    const liste = document.elementsFromPoint ? document.elementsFromPoint(klientX, klientY) : [];
    for (const e of liste) {
      if (!fyldSvg.contains(e)) continue;
      const f = e.closest('[data-felt]');
      if (f && fyldSvg.contains(f)) return f.getAttribute('data-felt');
    }
    return null;
  }

  // ---------- trin for trin ----------

  function transformer(x, y, el, stop) {
    let p = [x, y];
    for (let e = el; e && e !== stop; e = e.parentNode) {
      const t = e.transform && e.transform.baseVal && e.transform.baseVal.numberOfItems
        ? e.transform.baseVal.consolidate() : null;
      if (t) { const m = t.matrix; p = [m.a * p[0] + m.c * p[1] + m.e, m.b * p[0] + m.d * p[1] + m.f]; }
    }
    return p;
  }

  // Hvor det nye trin starter: første punkt i første figur (en cirkel/ellipse: øverste punkt).
  function startPunkt(gruppeNoder) {
    const figur = (function find(liste) {
      for (const n of liste) {
        if (n.localName === 'g') { const f = find([...n.children]); if (f) return f; } else return n;
      }
      return null;
    })(gruppeNoder);
    if (!figur) return null;
    const a = (k) => Number(figur.getAttribute(k)) || 0;
    let x = 0;
    let y = 0;
    switch (figur.localName) {
      case 'circle': x = a('cx'); y = a('cy') - a('r'); break;
      case 'ellipse': x = a('cx'); y = a('cy') - a('ry'); break;
      case 'rect': x = a('x'); y = a('y'); break;
      case 'line': x = a('x1'); y = a('y1'); break;
      case 'polygon': case 'polyline': {
        const tal = (figur.getAttribute('points') || '').match(new RegExp(NUMMER, 'g')) || [];
        x = Number(tal[0]) || 0; y = Number(tal[1]) || 0; break;
      }
      case 'path': {
        const m = (figur.getAttribute('d') || '').match(new RegExp('[Mm]\\s*(' + NUMMER + ')[\\s,]*(' + NUMMER + ')'));
        if (!m) return null;
        x = Number(m[1]); y = Number(m[2]); break;
      }
      default: return null;
    }
    return transformer(x, y, figur, null);
  }

  // Et trin-motiv vist ved trin k (0-baseret). tilstand: 'papir' (tidligere grå, nyt trin kraftigt), 'hjaelp'
  // (svage, stiplede hjælpelinjer til «tegn her») eller 'faerdig' (hele tegningen sort). k >= antal trin = færdig.
  function trinSvg(motiv, k, tilstand) {
    const n = motiv.trin.length;
    const faerdig = tilstand === 'faerdig' || k >= n;
    const svg = svgEl('svg', { viewBox: '0 0 ' + BREDDE + ' ' + HOEJDE, 'aria-hidden': 'true', focusable: 'false',
      class: 'lag lag-trin' + (tilstand === 'hjaelp' && !faerdig ? ' hjaelp' : '') });
    const sidst = faerdig ? n - 1 : Math.min(k, n - 1);
    for (let j = 0; j <= sidst; j++) {
      const t = motiv.trin[j];
      const klasse = faerdig ? 'trin-faerdig' : (j < k ? 'trin-gl' : 'trin-ny');
      const g = svgEl('g', { class: klasse + (t.sort ? ' sort' : '') });
      for (const node of t.noder) g.appendChild(node.cloneNode(true));
      svg.appendChild(g);
    }
    if (!faerdig && n) {
      const p = startPunkt(motiv.trin[k].noder);
      if (p) {
        const prik = svgEl('g', { class: 'startprik' });
        prik.appendChild(svgEl('circle', { cx: rund(p[0], 1), cy: rund(p[1], 1), r: 20 }));
        svg.appendChild(prik);
      }
    }
    return svg;
  }

  // ---------- streger på canvas ----------

  // Trykket (0–1) giver bredden. Finger og mus gemmes med 0,5, som giver præcis den valgte bredde.
  function trykFaktor(t) { return 0.35 + 1.3 * klem(t, 0, 1); }
  function regnbueFarve(grader) { return 'hsl(' + Math.round(((grader % 360) + 360) % 360) + ', 88%, 52%)'; }

  // Tegner én streg stykke for stykke (glattet med kvadratiske kurver gennem midtpunkterne), så den kan tegnes, mens
  // fingeren bevæger sig, og bagefter tegnes præcis ens igen ud fra de gemte punkter.
  function lavStregTegner(ctx, streg) {
    const p = streg.pkt;
    const visk = streg.vaerktoej === 'visk';
    const regnbue = streg.farve === 'regnbue';
    const start = regnbue && p.length >= 2 ? (p[0] * 7 + p[1] * 3) % 360 : 0;
    let k = 1;
    let afstand = 0;

    function begynd() {
      const s = ctx.canvas.width / BREDDE;
      ctx.save();
      ctx.setTransform(s, 0, 0, s, 0, 0);
      ctx.globalCompositeOperation = visk ? 'destination-out' : 'source-over';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
    function stil(i) {
      ctx.lineWidth = streg.bredde * trykFaktor(p[i * 3 + 2]);
      const f = visk ? '#000000' : regnbue ? regnbueFarve(start + afstand * 0.6) : streg.farve;
      ctx.strokeStyle = f;
      ctx.fillStyle = f;
    }
    function nye() {
      const n = p.length / 3;
      if (k >= n) return;
      begynd();
      for (; k < n; k++) {
        const i = k - 1;
        stil(i);
        ctx.beginPath();
        if (i === 0) {
          ctx.moveTo(p[0], p[1]);
          ctx.lineTo((p[0] + p[3]) / 2, (p[1] + p[4]) / 2);
        } else {
          ctx.moveTo((p[i * 3 - 3] + p[i * 3]) / 2, (p[i * 3 - 2] + p[i * 3 + 1]) / 2);
          ctx.quadraticCurveTo(p[i * 3], p[i * 3 + 1], (p[i * 3] + p[k * 3]) / 2, (p[i * 3 + 1] + p[k * 3 + 1]) / 2);
        }
        ctx.stroke();
        afstand += Math.hypot(p[k * 3] - p[i * 3], p[k * 3 + 1] - p[i * 3 + 1]);
      }
      ctx.restore();
    }
    function afslut() {
      nye();
      const n = p.length / 3;
      if (n < 1) return;
      begynd();
      const i = n - 1;
      stil(i);
      ctx.beginPath();
      if (n === 1) {
        ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.moveTo((p[i * 3 - 3] + p[i * 3]) / 2, (p[i * 3 - 2] + p[i * 3 + 1]) / 2);
        ctx.lineTo(p[i * 3], p[i * 3 + 1]);
        ctx.stroke();
      }
      ctx.restore();
    }
    return { nye, afslut };
  }

  function tegnAlle(ctx, streger) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const s of streger || []) lavStregTegner(ctx, s).afslut();
  }

  // Sætter canvas'ets opløsning efter skærmens pixeltæthed. Returnerer true, hvis den blev ændret (= tegn igen).
  function saetStoerrelse(canvas, cssBredde, cssHoejde) {
    const dpr = Math.min(rod.devicePixelRatio || 1, 3);
    let w = Math.max(1, Math.round(cssBredde * dpr));
    let h = Math.max(1, Math.round(cssHoejde * dpr));
    if (w > 4096) { h = Math.round(h * 4096 / w); w = 4096; }
    if (canvas.width === w && canvas.height === h) return false;
    canvas.width = w;
    canvas.height = h;
    return true;
  }

  // ---------- penslen (Pointer Events) ----------

  // v = { vaerktoej(): 'pensel'|'visk'|'spand', farve(), bredde(), kunPenTegner(), streger(): [streg],
  //       vedStreg(streg), vedSpand(klientX, klientY), vedViskTryk(klientX, klientY) → true hvis håndteret }
  // pointerup og pointercancel lyttes på vinduet, så et løft uden for lærredet aldrig efterlader noget hængende.
  function lavPensel(canvas, v) {
    const ctx = canvas.getContext('2d');
    let aktiv = null;           // en streg { id, type, start, streg, tegner } eller spanden { id, type, spand: [x, y] }
    let penNede = false;
    let sidstePen = -Infinity;
    const fingre = new Set();   // berøringer, der er nede lige nu
    let sidsteFinger = -Infinity;
    let flereFingre = false;    // to fingre landede tæt: intet med fingrene, før de alle er løftet
    const nu = () => (rod.performance ? rod.performance.now() : Date.now());

    function punkt(e) {
      const r = canvas.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return [rund(klem((e.clientX - r.left) / r.width * BREDDE, -200, BREDDE + 200), 1),
        rund(klem((e.clientY - r.top) / r.height * HOEJDE, -200, HOEJDE + 200), 1)];
    }
    function tryk(e) {
      if (e.pointerType !== 'pen') return 0.5;
      return e.pressure > 0 ? rund(Math.min(1, e.pressure), 2) : 0.5;
    }
    function erHaandflade(e) {
      return e.pointerType === 'touch' && v.kunPenTegner() && (penNede || nu() - sidstePen < HAANDFLADE_MS);
    }
    function tilfoej(e) {
      const p = punkt(e);
      if (!p) return;
      const pkt = aktiv.streg.pkt;
      const n = pkt.length;
      if (n >= 3) {
        const dx = p[0] - pkt[n - 3];
        const dy = p[1] - pkt[n - 2];
        if (dx * dx + dy * dy < MIN_AFSTAND2) return;
      }
      pkt.push(p[0], p[1], tryk(e));
    }
    function tegnIgen() {
      tegnAlle(ctx, v.streger());
      if (aktiv && aktiv.streg) { aktiv.tegner = lavStregTegner(ctx, aktiv.streg); aktiv.tegner.nye(); }
    }
    // Glemmer den aktive pointer (og et fyld, der venter).
    function glemAktiv() {
      if (aktiv && aktiv.fyldTimer) clearTimeout(aktiv.fyldTimer);
      aktiv = null;
    }
    // Afslutter den aktive streg, hvis løft gik tabt, og gemmer den, som barnet så den blive tegnet.
    function afslutTabt() {
      const a = aktiv;
      aktiv = null;
      a.tegner.afslut();
      if (a.streg.pkt.length >= 3) v.vedStreg(a.streg);
    }
    function afbryd() {
      if (!aktiv) return;
      const varStreg = !!aktiv.streg;
      glemAktiv();
      if (varStreg) tegnIgen();
    }
    // Spanden fylder, hvis a stadig er den aktive (ikke afbrudt af en håndflade, pointercancel eller fjern()).
    function fyld(a) {
      if (aktiv !== a) return;
      glemAktiv();
      v.vedSpand(a.spand[0], a.spand[1]);
    }
    // Husker en finger. true = den landede inden for ANDEN_FINGER_MS efter en anden, som stadig er nede.
    function fingerNed(e) {
      const t = nu();
      const taet = fingre.size > 0 && t - sidsteFinger < ANDEN_FINGER_MS;
      fingre.add(e.pointerId);
      sidsteFinger = t;
      return taet;
    }
    function slip(e) {
      if (e.pointerType === 'pen') { penNede = false; sidstePen = nu(); }
      if (e.pointerType === 'touch') {
        fingre.delete(e.pointerId);
        if (!fingre.size) flereFingre = false;
      }
    }

    function ned(e) {
      if (e.pointerType === 'pen') {
        penNede = true;
        sidstePen = nu();
        // Håndfladen landede før blyanten: dens streg er ikke ment — fjern den.
        if (aktiv && aktiv.type === 'touch' && v.kunPenTegner()) afbryd();
      }
      // Den primære berøring betyder, at ingen andre fingre er nede: et tabt løft må ikke låse fingrene (L1).
      if (e.pointerType === 'touch' && e.isPrimary) { fingre.clear(); flereFingre = false; }
      // Lander den primære pointer af samme slags som den aktive streg (en ny finger eller blyanten igen), er stregens
      // løft gået tabt: ellers ville den låse penslen, til barnet skifter skærm (L1, cr-2).
      if (e.isPrimary && aktiv && aktiv.streg && aktiv.type === e.pointerType && aktiv.id !== e.pointerId) afslutTabt();
      if (e.pointerType === 'touch' && fingerNed(e)) {
        flereFingre = true;
        if (aktiv && aktiv.type === 'touch') afbryd();     // også den første finger: det var ikke ment
      }
      if (aktiv) return;                                   // kun én tegnende pointer ad gangen
      if (e.pointerType === 'touch' && flereFingre) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (erHaandflade(e)) return;
      e.preventDefault();
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
      const vt = v.vaerktoej();
      // Spanden: blyant og mus fylder straks. En finger fylder ved løft eller senest ANDEN_FINGER_MS efter berøringen
      // (holdes den nede, skal der stadig ske noget); inden da kan en håndflade (flere fingre på én gang) afbryde den.
      if (vt === 'spand') {
        if (e.pointerType !== 'touch') { v.vedSpand(e.clientX, e.clientY); return; }
        const a = { id: e.pointerId, type: e.pointerType, spand: [e.clientX, e.clientY] };
        a.fyldTimer = setTimeout(() => fyld(a), ANDEN_FINGER_MS);
        aktiv = a;
        return;
      }
      const visk = vt === 'visk';
      const streg = { vaerktoej: visk ? 'visk' : 'pensel', farve: visk ? '#ffffff' : v.farve(),
        bredde: rund(v.bredde(), 1), pkt: [] };
      aktiv = { id: e.pointerId, type: e.pointerType, start: nu(), streg, tegner: lavStregTegner(ctx, streg) };
      tilfoej(e);
    }
    function flyt(e) {
      if (e.pointerType === 'pen') sidstePen = nu();
      if (!aktiv || e.pointerId !== aktiv.id || !aktiv.streg) return;
      e.preventDefault();
      const samlet = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
      for (const c of (samlet && samlet.length ? samlet : [e])) tilfoej(c);
      aktiv.tegner.nye();
    }
    function op(e) {
      slip(e);
      if (!aktiv || e.pointerId !== aktiv.id) return;
      if (aktiv.spand) { fyld(aktiv); return; }
      tilfoej(e);
      const a = aktiv;
      aktiv = null;
      a.tegner.afslut();
      const s = a.streg;
      if (s.pkt.length < 3) return;
      // Et kort tryk med viskelæderet på et farvet felt gør feltet hvidt igen (i stedet for en lille prik).
      if (s.vaerktoej === 'visk' && erEtTryk(s, nu() - a.start) && v.vedViskTryk && v.vedViskTryk(e.clientX, e.clientY)) {
        tegnIgen();
        return;
      }
      v.vedStreg(s);
    }
    // Systemet tog fingeren (fx et swipe fra kanten eller en systemgestus): stregen er ikke ment og gemmes ikke.
    function annuller(e) {
      slip(e);
      if (aktiv && e.pointerId === aktiv.id) afbryd();
    }

    canvas.addEventListener('pointerdown', ned);
    canvas.addEventListener('pointermove', flyt);
    rod.addEventListener('pointerup', op);
    rod.addEventListener('pointercancel', annuller);
    const ingenMenu = (e) => e.preventDefault();
    canvas.addEventListener('contextmenu', ingenMenu);

    return {
      tegnIgen,
      afbryd,
      get tegner() { return !!aktiv; },
      fjern() {
        glemAktiv();
        fingre.clear();
        canvas.removeEventListener('pointerdown', ned);
        canvas.removeEventListener('pointermove', flyt);
        rod.removeEventListener('pointerup', op);
        rod.removeEventListener('pointercancel', annuller);
        canvas.removeEventListener('contextmenu', ingenMenu);
      },
    };
  }

  // Et tryk = kort og næsten stille: fingeren kom aldrig TRYK_RADIUS fra startpunktet (lidt rysten er tilladt).
  function erEtTryk(s, varighed) {
    if (!(varighed < TRYK_MS)) return false;
    const p = s.pkt;
    for (let i = 3; i < p.length; i += 3) {
      if (Math.hypot(p[i] - p[0], p[i + 1] - p[1]) >= TRYK_RADIUS) return false;
    }
    return true;
  }

  // ---------- miniaturer ----------

  let miniCanvas = null;
  let miniKoe = Promise.resolve();

  // Stregerne som et PNG-billede (blob-URL) til miniaturer — ét genbrugt canvas i stedet for ét pr. miniature.
  function stregBillede(streger) {
    const job = miniKoe.then(() => new Promise((ok, nej) => {
      if (!miniCanvas) miniCanvas = document.createElement('canvas');
      miniCanvas.width = 600;
      miniCanvas.height = 480;
      tegnAlle(miniCanvas.getContext('2d'), streger);
      miniCanvas.toBlob((b) => (b ? ok(URL.createObjectURL(b)) : nej(new Error('Miniaturen kunne ikke laves'))),
        'image/png');
    }));
    // Køen skal fortsætte efter en fejl; selve fejlen går videre til kalderen gennem «job».
    miniKoe = job.then(null, () => null);
    return job;
  }

  // En lille tegning: motivets felter (med farver) + stregerne + omridsene. motiv = null → kun stregerne på hvidt.
  // vedFejl(fejl) kaldes, hvis stregbilledet ikke kan laves.
  function lavMini(motiv, felter, streger, vedFejl) {
    const boks = document.createElement('div');
    boks.className = 'mini';
    if (motiv && motiv.felter && motiv.felter.length) boks.appendChild(fyldLag(motiv, felter, true));
    else {
      const papir = svgEl('svg', { viewBox: '0 0 ' + BREDDE + ' ' + HOEJDE, class: 'lag', 'aria-hidden': 'true' });
      papir.appendChild(svgEl('rect', { x: 0, y: 0, width: BREDDE, height: HOEJDE, fill: '#ffffff' }));
      boks.appendChild(papir);
    }
    if (streger && streger.length) {
      const img = document.createElement('img');
      img.className = 'lag';
      img.alt = '';
      img.decoding = 'async';
      boks.appendChild(img);
      stregBillede(streger).then((url) => {
        img.onload = () => URL.revokeObjectURL(url);
        img.onerror = () => { URL.revokeObjectURL(url); if (vedFejl) vedFejl(new Error('Miniaturen kunne ikke vises')); };
        img.src = url;
      }, (fejl) => { if (vedFejl) vedFejl(fejl); });
    }
    if (motiv && motiv.felter && motiv.felter.length) boks.appendChild(stregLag(motiv));
    return boks;
  }

  // Et trin-motiv som lille billede (hele tegningen, sidste trin fremhævet).
  function lavTrinMini(motiv, fremhaevSidste) {
    const boks = document.createElement('div');
    boks.className = 'mini';
    const papir = svgEl('svg', { viewBox: '0 0 ' + BREDDE + ' ' + HOEJDE, class: 'lag', 'aria-hidden': 'true' });
    papir.appendChild(svgEl('rect', { x: 0, y: 0, width: BREDDE, height: HOEJDE, fill: '#ffffff' }));
    boks.appendChild(papir);
    const n = motiv.trin.length;
    boks.appendChild(trinSvg(motiv, fremhaevSidste ? n - 1 : n, fremhaevSidste ? 'papir' : 'faerdig'));
    return boks;
  }

  const Tegn = { NS, BREDDE, HOEJDE, hentMotiv, fyldLag, farvFelt, stregLag, feltVed, startPunkt, trinSvg,
    trykFaktor, lavStregTegner, tegnAlle, saetStoerrelse, lavPensel, lavMini, lavTrinMini, svgEl };
  rod.Tegn = Tegn;
})(typeof self !== 'undefined' ? self : this);
