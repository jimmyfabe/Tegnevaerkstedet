// app.js — skærmene (mindste udgave, 13-11-2026): vælg dit tema → forside → vælg tema → vælg tegning → farvelæg,
// og Mine tegninger. Trin for trin, voksenhjørnet og «flere farver» kommer senere. Barnet skal ikke læse noget:
// al tekst står kun i aria-label.
(function () {
  'use strict';

  const app = document.getElementById('app');
  const advarsel = document.getElementById('advarsel');
  const fejltekst = document.getElementById('fejltekst');
  const M = self.MOTIVER || { farvelaeg: [], trin: [] };
  const TEMAER = [
    { id: 'dino', navn: 'Dinosaurer', motiv: 't-rex' },
    { id: 'enhjorning', navn: 'Enhjørninger', motiv: 'enhjorning' },
    { id: 'dyr', navn: 'Dyr', motiv: 'kanin' },
    { id: 'hav', navn: 'Havet', motiv: 'fisk' },
    { id: 'jul', navn: 'Jul', motiv: 'snemand' },
  ];
  const FARVER = ['#e03131', '#f76707', '#fcc419', '#94d82d', '#2f9e44', '#74c0fc', '#1971c2', '#9c36b5', '#f783ac',
    '#8d5524', '#212529', 'regnbue'];
  const KLARE = ['#ff6b6b', '#ffa94d', '#ffe066', '#8ce99a', '#66d9e8', '#74c0fc', '#b197fc', '#faa2c1'];
  const TYKKELSER = [10, 24, 50];
  const IKON = {
    hjem: '<path d="M8 30 L32 10 L56 30 M14 26 V54 H50 V26" />',
    fortryd: '<path d="M22 14 L10 26 L22 38 M10 26 H40 a14 14 0 0 1 0 28 H26" />',
    spand: '<path d="M14 26 L34 10 L54 30 L34 50 Z M54 34 q6 10 0 16 q-6 -6 0 -16" />',
    pensel: '<path d="M44 8 L56 20 L30 46 L18 34 Z M18 34 q-8 2 -8 12 q0 6 -4 8 q14 2 20 -6 l4 -2" />',
    visk: '<path d="M10 40 L34 16 L54 36 L36 54 H22 Z M22 28 L42 48" />',
    ok: '<path d="M12 34 L26 48 L52 16" />',
    tegninger: '<rect x="8" y="10" width="48" height="44" rx="4" /><path d="M14 46 L28 30 L38 40 L44 34 L52 46" />',
    farve: '<circle cx="32" cy="32" r="22" /><circle cx="24" cy="24" r="4" /><circle cx="38" cy="22" r="4" /><circle cx="44" cy="34" r="4" />',
    tilbage: '<path d="M38 12 L18 32 L38 52" />',
    gave: '<rect x="10" y="26" width="44" height="28" rx="3" /><path d="M8 18 H56 V26 H8 Z M32 18 V54 M32 18 q-14 -14 -18 -4 q4 6 18 4 q14 -14 18 -4 q-4 6 -18 4" />',
    lyd: '<path d="M10 25 H20 L34 13 V51 L20 39 H10 Z M43 24 q6 8 0 16 M50 17 q12 15 0 30" />',
    igen: '<path d="M5 32 Q32 6 59 32 Q32 58 5 32 Z" /><circle cx="32" cy="32" r="9" />',   // et øje: se stregen igen
    spil: '<path d="M22 13 L51 32 L22 51 Z" />',
    blyant: '<path d="M11 53 L15 39 L43 11 L53 21 L25 49 Z M37 17 L47 27 M15 39 L25 49" />',
  };
  // «Tegn med mig» (laer.js + lektioner.js). Mangler de (fx i test-opstart.js), er appen den gamle farvelægningsbog.
  const LEKTIONER = Array.isArray(self.LEKTIONER) ? self.LEKTIONER : [];
  const laerKlar = () => !!self.Laer && LEKTIONER.length > 0;
  // Lærerne er de to første temaer: barnets tema er dets lærer.
  const LAERER = {
    dino: { navn: 'Dinoen', billede: 'billeder/laerer-dino.png' },
    enhjorning: { navn: 'Enhjørningen', billede: 'billeder/laerer-enhjorning.png' },
  };
  const REPLIK = {
    hej: 'Hej! Skal vi tegne sammen?',
    lektioner: 'Hvad skal vi tegne i dag?',
    valg: 'Papir eller iPad? Du bestemmer.',
    vis: 'Se, sådan tegnede du den!',
    papir: 'Hold din tegning op. Den er din!',
  };
  const LAER_FARVER = ['#69db7c', '#ffd43b', '#ffa94d', '#ff8787', '#faa2c1', '#b197fc', '#74c0fc', '#c49a6c', '#ced4da',
    '#ffffff'];
  // Tegninger (egne SVG'er, ingen tekst): logoet, papir eller iPad, og paletten på Farvelæg-døren.
  const TEGNING = {
    logo: ['0 0 120 80', '<g fill="none" stroke-width="10"><path d="M12 74a48 48 0 0 1 96 0" stroke="#ff6b6b"/>' +
      '<path d="M22 74a38 38 0 0 1 76 0" stroke="#ffa94d"/><path d="M32 74a28 28 0 0 1 56 0" stroke="#ffd43b"/>' +
      '<path d="M42 74a18 18 0 0 1 36 0" stroke="#69db7c"/></g>'],
    papir: ['0 0 240 180', '<g transform="rotate(-6 120 90)"><rect x="36" y="24" width="150" height="128" rx="6" ' +
      'fill="#fff" stroke="#2b2118" stroke-width="5"/><path d="M66 124c0-32 18-56 46-56s42 20 42 44" fill="none" ' +
      'stroke="#f76707" stroke-width="6" stroke-linecap="round"/></g><g transform="rotate(32 156 118)"><rect x="144" ' +
      'y="20" width="24" height="80" rx="7" fill="#4dabf7" stroke="#2b2118" stroke-width="5"/><rect x="144" y="20" ' +
      'width="24" height="24" rx="7" fill="#1c7ed6" stroke="#2b2118" stroke-width="5"/><path d="M148 100h16l-8 18z" ' +
      'fill="#2b2118" stroke="#2b2118" stroke-width="3" stroke-linejoin="round"/></g>'],
    ipad: ['0 0 240 180', '<rect x="22" y="24" width="186" height="132" rx="18" fill="#495057" stroke="#2b2118" ' +
      'stroke-width="5"/><rect x="36" y="38" width="158" height="104" rx="6" fill="#fff"/><path d="M70 120c0-30 ' +
      '16-52 42-52s38 18 38 38" fill="none" stroke="#f76707" stroke-width="6" stroke-linecap="round"/><g ' +
      'transform="rotate(30 150 106)"><rect x="143" y="14" width="14" height="78" rx="4" fill="#f8f9fa" ' +
      'stroke="#2b2118" stroke-width="4"/><path d="M143 92h14l-7 14z" fill="#adb5bd" stroke="#2b2118" ' +
      'stroke-width="4" stroke-linejoin="round"/></g>'],
    palet: ['0 0 200 160', '<path d="M98 16C46 16 14 48 16 86c2 40 42 62 76 54 18-4 14-22 30-26 16-4 34 8 52-6 ' +
      '20-16 14-50-6-70C154 24 128 16 98 16z" fill="#fffdf7" stroke="#2b2118" stroke-width="6" ' +
      'stroke-linejoin="round"/><circle cx="54" cy="70" r="14" fill="#ff8787" stroke="#2b2118" stroke-width="4"/>' +
      '<circle cx="86" cy="44" r="14" fill="#ffd43b" stroke="#2b2118" stroke-width="4"/><circle cx="126" cy="44" ' +
      'r="14" fill="#69db7c" stroke="#2b2118" stroke-width="4"/><circle cx="158" cy="68" r="14" fill="#74c0fc" ' +
      'stroke="#2b2118" stroke-width="4"/><circle cx="66" cy="106" r="14" fill="#b197fc" stroke="#2b2118" ' +
      'stroke-width="4"/><g transform="rotate(38 132 112)"><rect x="124" y="84" width="16" height="66" rx="7" ' +
      'fill="#c49a6c" stroke="#2b2118" stroke-width="5"/><path d="M122 86h20l-3-20q-7-12-14 0z" fill="#ff8787" ' +
      'stroke="#2b2118" stroke-width="5" stroke-linejoin="round"/></g>'],
  };

  let indst = Gem.indstillinger();
  let rydOp = null;           // kaldes, når en skærm forlades (gem, fjern lyttere); svarer med gemmet (et løfte)
  let afsked = Promise.resolve(true);   // gemmet fra den senest forladte skærm: true = gemt (eller intet at gemme)
  let festTimer = null;       // fra ✓ til galleriet; ryddes, når barnet selv skifter skærm
  let skaerm = '';
  let skiftNr = 0;            // tæller skærmskiftene: en skærm, der fejler, må kun røre appen, mens den er fremme
  let genindlaesVedForside = false;
  // Tegninger, hvis seneste gem fejlede: id → den kopi, der ikke blev gemt. Hjem venter ikke på gemmet, så fejler det
  // efter skærmskiftet, findes tegningen ellers ingen steder (sec-F2). En tegning står her, til et nyere gem af den
  // starter (hvert gem har hele tegningen med; fejler det, kommer dets kopi her i stedet), eller kopien selv er gemt.
  const ugemt = new Map();
  let proeverUgemt = null;    // den igangværende gemUgemt-kørsel
  let antalFelt = null;       // forsidens tal, mens forsiden er fremme
  let antalNr = 0;            // nummeret på den seneste optælling: kun den må skrive tallet
  let vaegFelt = null;        // væggen på døren «Mine tegninger», mens forsiden er fremme

  // ---------- hjælpere ----------
  function el(tag, klasse, boern) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    for (const b of boern || []) if (b) e.appendChild(b);
    return e;
  }
  function ikon(navn) {
    const s = document.createElementNS(Tegn.NS, 'svg');
    s.setAttribute('viewBox', '0 0 64 64');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'ikon');
    s.innerHTML = IKON[navn];
    return s;
  }
  function tegning(navn, klasse) {
    const s = document.createElementNS(Tegn.NS, 'svg');
    s.setAttribute('viewBox', TEGNING[navn][0]);
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'tegning ' + (klasse || ''));
    s.innerHTML = TEGNING[navn][1];
    return s;
  }
  // Kan et billede ikke hentes (fx offline, før det ligger i cachen), ser barnet et tomt felt, og ⚠ siger hvorfor.
  function billede(src, klasse) {
    const i = el('img', klasse);
    i.alt = '';
    i.draggable = false;
    i.onerror = () => visFejl(new Error('Billedet ' + src + ' kunne ikke hentes. Tjek nettet, og åbn appen igen.'));
    i.src = src;
    return i;
  }
  function knap(klasse, label, indhold, fn) {
    const b = el('button', 'knap ' + (klasse || ''), indhold);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    // En knap, som spaerKnap har spærret, gør intet ved et tryk.
    b.addEventListener('click', (e) => { e.preventDefault(); if (b.getAttribute('aria-disabled') !== 'true') fn(e); });
    return b;
  }
  // Et dobbelttryk må ikke nå en knap, der lige er kommet frem: Næste i et nyt trin, eller Farvs ✓, der står, hvor
  // Næste stod (L-4). Knappen tager først imod efter ms. Imens er den aria-disabled (en skærmlæser siger det, og e2e
  // venter på den), men den ser ens ud, så den ikke blinker. Et nyt kald starter pausen forfra.
  const spaerUr = new WeakMap();
  function spaerKnap(b, ms) {
    clearTimeout(spaerUr.get(b));
    b.setAttribute('aria-disabled', 'true');
    spaerUr.set(b, setTimeout(() => { spaerUr.delete(b); b.removeAttribute('aria-disabled'); }, ms));
  }
  // Fejlen som tekst til en voksen: hvad gik galt, og hvad gør man. vedGem: fejlen kom fra et gem af tegningen.
  function forklar(fejl, vedGem) {
    const navn = fejl && typeof fejl.name === 'string' ? fejl.name : '';
    // Fuldt lager kan også ramme et temavalg (localStorage): kun et fejlet gem lover, at en tegning mangler (R4-3).
    // Uden for et gem er temavalget det eneste, der skriver (gemIndstillinger), og temaet bruges alligevel; det
    // huskes bare ikke til næste start, så der er intet at «prøve igen» (ui-F6).
    if (navn === 'QuotaExceededError') {
      return vedGem
        ? 'Tegningen blev ikke gemt, fordi der ikke er mere plads på enheden. Slet nogle billeder eller apps, og prøv igen.'
        : 'Der er ikke mere plads på enheden, så temaet blev ikke husket. Slet nogle billeder eller apps.';
    }
    // Browserens egen tekst (fx iOS' «Connection to Indexed Database server lost …») er engelsk og siger intet til en
    // voksen: vis kun fejlens navn. Vores egne fejl (navnet «Error») har allerede en dansk tekst. Kun et fejlet gem
    // lover, at en tegning mangler; en læsning, et temavalg, en kodefejl eller en service worker gør ikke.
    if (navn && navn !== 'Error') {
      return (vedGem ? 'Tegningen blev ikke gemt.' : 'Noget gik galt.') + ' Luk appen helt, og åbn den igen. (' + navn + ')';
    }
    return String((fejl && fejl.message) || fejl || 'Ukendt fejl');
  }
  // ⚠ vises; et tryk på den viser den seneste fejl (barnet skal ikke læse den, men en voksen kan). En vigtig fejl (et
  // fejlet gem eller cookie-beskeden) overskrives kun af en ny vigtig fejl: fx læser forsiden efter Hjem, og fejler det
  // også, er tegningen det vigtige. forklar() får vigtig som vedGem: cookie-beskeden er vores egen tekst og vises ordret.
  let vigtigVist = false;
  function visFejl(fejl, vigtig) {
    console.error(fejl);
    if (vigtigVist && !vigtig) return;
    vigtigVist = !!vigtig;
    const tekst = forklar(fejl, vigtig);
    advarsel.hidden = false;
    advarsel.title = tekst;
    fejltekst.textContent = tekst;
  }
  function lukFejltekst() {
    fejltekst.hidden = true;
    advarsel.setAttribute('aria-expanded', 'false');
  }
  advarsel.addEventListener('click', () => {
    if (!fejltekst.hidden) { lukFejltekst(); return; }
    fejltekst.hidden = false;
    advarsel.setAttribute('aria-expanded', 'true');
  });
  // Escape lukker boblen (fx fra iPad'ens tastaturcover), og fokus kommer tilbage til ⚠.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || fejltekst.hidden) return;
    lukFejltekst();
    advarsel.focus();
  });
  // Et tryk uden for boblen lukker den og gør ikke andet: det når hverken papiret (tegne, fylde) eller en knap. Klikket,
  // som browseren sender efter trykket, stoppes også. Lander flere fingre (eller håndflade og blyant) i samme greb,
  // sluges de andre også: en anden pointer inden for SAMME_GREB_MS efter det lukkende tryk (som ANDEN_FINGER_MS i
  // tegn.js), eller en finger senere, så længe en slugt pointer fra grebet stadig er nede (en hånd lander). Det sidste
  // gælder højst GREB_NEDE_MAKS_MS, så et tabt pointerup aldrig kan låse appen, og aldrig blyanten: den sættes ned med
  // vilje, mens håndfladen hviler. Musen har samme id fra klik til klik og sluges ikke.
  // Målene huskes til næste klik eller næste tryk, og højst KLIK_MS efter, at grebet er løftet: et klik, der kommer
  // senere uden et tryk først (fx VoiceOver), er ikke trykkets klik. Uret starter ved løftet, så et langt tryk på en
  // knap heller ikke trykker knappen.
  const SAMME_GREB_MS = 150;
  const GREB_NEDE_MAKS_MS = 2000;
  const KLIK_MS = 1000;
  let slugKlik = [];
  let slugtVed = -Infinity;
  let slugtId = null;
  const slugteNede = new Set();     // id'er på slugte pointere, der ikke er løftet endnu
  let glemKlikTimer = null;
  const hoererSammen = (a, b) => !!a && !!b && typeof a.contains === 'function' && typeof b.contains === 'function' &&
    (a.contains(b) || b.contains(a));
  document.addEventListener('pointerdown', (e) => {
    const lukker = !fejltekst.hidden && !advarsel.contains(e.target) && !fejltekst.contains(e.target);
    // Afstanden, ikke forskellen: har det lukkende tryk og dette hver sin tidsbase (epoch-ms og ms siden sidens start),
    // må forskellen aldrig blive negativ og gøre alle senere tryk til «samme greb».
    const afstand = Math.abs(e.timeStamp - slugtVed);
    const sammeGreb = !lukker && e.pointerId !== slugtId && (afstand < SAMME_GREB_MS ||
      (e.pointerType === 'touch' && slugteNede.size > 0 && afstand < GREB_NEDE_MAKS_MS));
    if (!lukker && !sammeGreb) { slugKlik = []; return; }
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(glemKlikTimer);
    if (lukker) {
      lukFejltekst();
      slugKlik = [];
      slugteNede.clear();
      slugtVed = e.timeStamp;
      slugtId = e.pointerId;
    }
    slugteNede.add(e.pointerId);
    slugKlik.push(e.target);
  }, true);
  // Den sidste slugte pointer er løftet: klikket kommer straks (iOS venter højst ca. 350 ms), ellers glemmes målene.
  // Går et pointerup tabt, glemmes de først ved næste tryk, som før.
  const sluppet = (e) => {
    if (!slugteNede.delete(e.pointerId) || slugteNede.size) return;
    clearTimeout(glemKlikTimer);
    glemKlikTimer = setTimeout(() => { slugKlik = []; }, KLIK_MS);
  };
  document.addEventListener('pointerup', sluppet, true);
  document.addEventListener('pointercancel', sluppet, true);
  // Et klik fra tastaturet (Enter/Mellemrum: detail 0) kommer aldrig fra et tryk og sluges aldrig.
  document.addEventListener('click', (e) => {
    const trykket = slugKlik;
    slugKlik = [];
    if (e.detail === 0 || !trykket.some((t) => hoererSammen(t, e.target))) return;
    e.preventDefault();
    e.stopPropagation();
  }, true);
  function nyMotivInfo(id) { return M.farvelaeg.find((m) => m.id === id) || null; }
  // Prøver de ugemte kopier igen: når appen kommer frem, og før tegningerne læses. Én kørsel ad gangen (et nyt kald
  // venter på den igangværende). Afviser aldrig: en ny fejl vises med ⚠, og kopien bliver til næste forsøg.
  // Kopien hentes lige før sit gem: har et nyere gem imens fjernet den, må den ældre kopi ikke skrives oven på (M1).
  function gemUgemt() {
    if (!proeverUgemt) {
      proeverUgemt = (async () => {
        for (const id of [...ugemt.keys()]) {
          const kopi = ugemt.get(id);
          if (!kopi) continue;
          try {
            await Gem.gem(kopi);
            if (ugemt.get(kopi.id) === kopi) ugemt.delete(kopi.id);   // ellers er et nyere gem startet imens
            efterGem();
          } catch (e) { visFejl(e, true); }
        }
      })().then(() => { proeverUgemt = null; });
    }
    return proeverUgemt;
  }
  // Den nyeste udgave af en gemt tegning: den ugemte kopi, hvis tegningens seneste gem fejlede. Ellers kunne barnet
  // tegne videre på den ældre udgave, og næste gem ville overskrive det, der ikke blev gemt.
  const nyeste = (rec) => (rec && ugemt.get(rec.id)) || rec;
  // Efter et gem, der lykkes: siger ⚠, at en tegning ikke blev gemt, og er alle tegninger nu gemt, er beskeden ikke
  // længere sand og skjules (R4-1, ui-F2). Mangler en anden tegning stadig sit gem, står beskeden, og en senere
  // ligegyldig fejl må ikke skjule den (sec-F3). Gemmes der kun i hukommelsen, står cookie-beskeden (R4-2).
  // Er forsiden fremme, tælles tegningerne igen: gemmet kan være landet, efter at forsiden talte (LAV 7).
  function efterGem() {
    if (antalFelt) taelTegninger().catch(visFejl);
    if (!vigtigVist || ugemt.size || Gem.status.kunHukommelse) return;
    vigtigVist = false;
    advarsel.hidden = true;
    lukFejltekst();
  }
  // Gemmekøen for én tegneskærm. hentRec() giver skærmens tegning (null: intet at gemme endnu).
  // gemNu svarer true, når tegningen er gemt (eller intet var ændret), og false, når gemmet fejlede (⚠ vises).
  // Står der allerede et gem i kø bag det igangværende, får det bare den nyeste kopi (hvert gem gemmer hele
  // tegningen): så venter ✓ højst på ét gem foran sig, ikke på hele køen (A1).
  function lavGemmer(hentRec) {
    let gemTimer = null;
    let gemKoe = Promise.resolve(true);
    let ventende = null;    // { kopi }: gemmet, der venter bag det igangværende (kun det seneste står i kø)
    let fejlede = false;    // det seneste gem fejlede: Hjem skal prøve igen, ikke bare svare med fejlen (sec-F2)
    function gemNu() {
      clearTimeout(gemTimer);
      gemTimer = null;
      const rec = hentRec();
      if (!rec) return gemKoe;
      rec.aendret = Date.now();
      const kopi = JSON.parse(JSON.stringify(rec));
      if (ventende) { ventende.kopi = kopi; return gemKoe; }
      const naeste = { kopi };
      ventende = naeste;
      // Et gem, der lykkes, skjuler ⚠ «ikke gemt», når ingen tegning mangler sit gem (efterGem). Fejler gemmet, huskes
      // kopien i `ugemt`; et nyt gem af tegningen har alt med, så det tager kopiens plads, når det starter (sec-F2).
      gemKoe = gemKoe.then(() => {
        if (ventende === naeste) ventende = null;
        ugemt.delete(naeste.kopi.id);
        return Gem.gem(naeste.kopi);
      }).then(() => { fejlede = false; efterGem(); return true; },
        (e) => { fejlede = true; ugemt.set(naeste.kopi.id, naeste.kopi); visFejl(e, true); return false; });
      return gemKoe;
    }
    function planlaeg() { clearTimeout(gemTimer); gemTimer = setTimeout(gemNu, 800); }
    // Ved afsked: et gem, der allerede er i gang, eller et nyt forsøg, hvis det seneste fejlede (fx fuldt lager, der er
    // frigjort siden): et fejlet gemKoe ville ellers bare være svaret, og intet blev prøvet igen (sec-F2).
    function vedAfsked() { return (gemTimer || fejlede) ? gemNu() : gemKoe; }
    return { gemNu, planlaeg, vedAfsked };
  }
  // Forlader skærmen (gem, fjern lyttere). Svarer med et løfte: true, når skærmens sidste gem er færdigt.
  function forladSkaerm() {
    clearTimeout(festTimer);
    festTimer = null;
    if (rydOp) {
      const r = rydOp;
      rydOp = null;
      try { afsked = Promise.resolve(r()); } catch (e) { visFejl(e); afsked = Promise.resolve(false); }
    }
    return afsked;
  }
  function skift(navn, bygger) {
    forladSkaerm();
    lukFejltekst();
    skaerm = navn;
    antalFelt = null;
    vaegFelt = null;
    if (self.Laer) Laer.tie();
    app.replaceChildren();
    document.body.dataset.skaerm = navn;
    document.body.dataset.tema = indst.tema || 'dino';
    window.scrollTo(0, 0);
    const nr = ++skiftNr;
    // Fejler skærmen, før den har vist noget (fx er canvas-hukommelsen brugt op på iPad'en), står barnet ikke på en
    // tom skærm: læreren og en Hjem-knap, og ⚠ viser en voksen hvorfor (G3, M1). Kun hvis skærmen stadig er fremme.
    Promise.resolve().then(bygger).catch((e) => {
      if (nr === skiftNr && !app.children.length) app.appendChild(noedflade());
      visFejl(e);
    });
  }
  function hjemKnap() { return knap('hjem', 'Hjem', [ikon('hjem')], () => visForside()); }
  function noedflade() {
    return el('div', 'skaerm noedflade', [bar([hjemKnap()]), el('div', 'noed-laerer', [billede(LAERER[laerer()].billede, 'maskot')])]);
  }
  // En flise med et motiv som billede (med kladdens farver, hvis der er en).
  function motivFlise(info, rec, label, fn) {
    const b = knap('flise', label, [], fn);
    Tegn.hentMotiv(info).then((motiv) => {
      b.appendChild(Tegn.lavMini(motiv, rec ? rec.felter : {}, rec ? rec.streger : [], visFejl));
    }).catch(visFejl);
    return b;
  }

  function niveauPrikker(n) {
    const prikker = el('span', 'niveau');
    for (let i = 0; i < n; i++) prikker.appendChild(el('i'));
    return prikker;
  }

  // ---------- læreren ----------
  const laerer = () => (indst.tema === 'enhjorning' ? 'enhjorning' : 'dino');
  // Temavalget huskes til næste start. Kan det ikke gemmes, bruges temaet alligevel (⚠ siger hvorfor).
  function vaelgTema(id) {
    try { indst = Gem.gemIndstillinger(Object.assign({}, indst, { tema: id })); } catch (e) { visFejl(e); indst.tema = id; }
  }
  // Læreren siger replikken (iPad'ens stemme), og den står i boblen til en voksen.
  function sig(tekst, boble) {
    if (boble) boble.textContent = tekst;
    if (self.Laer) Laer.sig(tekst, visFejl);
  }
  function bar(boern) { return el('div', 'bar', boern); }
  function lydKnap(fn) { return knap('lyd', 'Sig det igen', [ikon('lyd')], fn); }
  function laererMini(boble) { return el('div', 'midt', [billede(LAERER[laerer()].billede, 'maskot mini'), boble]); }
  // Holder tavlen i 5:4 og så stor som muligt i holderen (minus kant på hver side). fn(w, h) ved hver ny størrelse.
  function hold54(holder, tavle, kant, fn) {
    const tilpas = () => {
      const r = holder.getBoundingClientRect();
      const w = Math.max(120, Math.min(r.width - 2 * kant, (r.height - 2 * kant) * 1.25));
      tavle.style.width = w + 'px';
      tavle.style.height = (w * 0.8) + 'px';
      fn(w, w * 0.8);
    };
    const ro = new ResizeObserver(() => requestAnimationFrame(tilpas));
    ro.observe(holder);
    tilpas();
    return ro;
  }

  // ---------- første gang: vælg din lærer (= dit tema) ----------
  function visVaelgEgetTema() {
    skift('eget-tema', () => {
      const raekke = el('div', 'store-kort');
      for (const t of TEMAER.slice(0, 2)) {
        const mini = el('div', 'mini', [billede(LAERER[t.id].billede, 'laerer-billede')]);
        raekke.appendChild(knap('flise laerer-kort ' + t.id, t.navn, [mini], () => {
          vaelgTema(t.id);
          visForside(true);
        }));
      }
      app.appendChild(raekke);
    });
  }

  // ---------- forside ----------
  // En ny udgave tages i brug ved at genindlæse, men først når det sidste gem er færdigt, og kun hvis barnet stadig
  // er på skærmen `her`. Fejlede gemmet, bliver appen (⚠ viser hvorfor), så fejlen ikke forsvinder med genindlæsningen.
  // Det samme, så længe en tegning ikke er gemt: genindlæsningen ville glemme kopien i `ugemt`. Gemmes der kun i
  // hukommelsen, genindlæses der aldrig af sig selv: sessionens tegninger ville forsvinde uden varsel (sec-F1).
  async function genindlaesNaarGemt(her) {
    if (Gem.status.kunHukommelse) return;
    if (!(await afsked)) return;
    await gemUgemt();
    if (!ugemt.size && skaerm === her) location.reload();
  }
  // Skærmen skiftes altid straks (også når gemmet hænger); en ny udgave genindlæses bagefter.
  // hils === true: læreren er lige valgt og siger hej (ellers kun, når barnet trykker på den).
  function visForside(hils) {
    const nyUdgave = genindlaesVedForside;
    if (indst.tema) visForsiden(hils === true); else visVaelgEgetTema();
    if (nyUdgave) genindlaesNaarGemt(skaerm);
  }
  const lektion = (id) => LEKTIONER.find((l) => l.id === id) || null;
  // Lektionerne med barnets eget tema først (ellers i lektioner.js' rækkefølge).
  const lektionerEgneFoerst = () => LEKTIONER.filter((l) => l.tema === laerer()).concat(LEKTIONER.filter((l) => l.tema !== laerer()));
  // Forsiden: læreren til venstre, den store dør «Tegn med mig» i midten, Farvelæg og Mine tegninger til højre.
  function visForsiden(hils) {
    skift('forside', async () => {
      const L = laerer();
      const boble = el('div', 'boble');
      boble.textContent = REPLIK.hej;
      const maskot = knap('maskot-knap', 'Hør igen', [billede(LAERER[L].billede, 'maskot vinker')], () => sig(REPLIK.hej, boble));
      const vaelg = el('div', 'vaelg-laerer', TEMAER.slice(0, 2).map((t) => {
        const b = knap('lille-laerer', LAERER[t.id].navn + ' er lærer', [billede(LAERER[t.id].billede)], () => {
          vaelgTema(t.id);
          visForsiden(true);
        });
        b.setAttribute('aria-pressed', String(t.id === L));
        return b;
      }));
      const gitter = el('div', 'forside-gitter' + (laerKlar() ? '' : ' uden-laer'), [el('div', 'laerer', [boble, maskot, vaelg])]);
      if (laerKlar()) {
        gitter.appendChild(knap('doer tegn', 'Tegn med mig', [billede(lektionerEgneFoerst()[0].billede, 'doer-billede'),
          ikon('blyant')], visLektioner));
      }
      const antal = el('span', 'antal');
      const vaegMini = el('span', 'vaeg-mini', [0, 1, 2].map(() => el('span', 'ramme ledig')));
      gitter.appendChild(el('div', 'sidedoere', [
        knap('doer stort start', 'Farvelæg', [tegning('palet')], visTemaer),
        knap('doer stort galleri', 'Mine tegninger', [vaegMini, antal], () => visGalleri(null)),
      ]));
      const logo = el('div', 'logo', [tegning('logo')]);
      logo.appendChild(el('span')).textContent = 'Tegneværkstedet';
      app.appendChild(el('div', 'skaerm forside', [logo, gitter]));
      const v = el('div', 'version');
      v.textContent = self.VERSION || '';
      app.appendChild(v);
      if (hils) sig(REPLIK.hej, boble);
      antalFelt = antal;
      vaegFelt = vaegMini;
      await gemUgemt();
      await taelTegninger();
    });
  }
  // Tæller tegningerne til forsidens tal og fylder væggen på døren. Overhaler en nyere optælling en ældre, vinder den
  // nyere. Væggen viser de nyeste tegninger fra «Tegn med mig», og den fyldes igen, når et gem lander (LAV 7).
  async function taelTegninger() {
    const felt = antalFelt;
    const vaeg = vaegFelt;
    if (!felt) return;                      // barnet har forladt forsiden
    const nr = ++antalNr;
    const liste = await Gem.alle();
    if (nr !== antalNr || felt !== antalFelt) return;
    felt.textContent = liste.length ? String(liste.length) : '';
    if (vaeg && laerKlar()) fyldVaeg(vaeg, liste);
  }
  function fyldVaeg(vaeg, liste) {
    const trin = liste.filter((r) => r.slags === 'trin' && lektion(r.motiv)).slice(0, 3);
    vaeg.replaceChildren(...[0, 1, 2].map((i) => {
      if (!trin[i]) return el('span', 'ramme ledig');
      const r = nyeste(trin[i]);
      return el('span', 'ramme', [Laer.lavMini(lektion(r.motiv), r, visFejl)]);
    }));
  }

  // ---------- Tegn med mig: vælg lektion → papir eller iPad → trinene → farv → vis frem ----------
  function visLektioner() {
    skift('lektioner', async () => {
      const boble = el('div', 'boble lille');
      const gitter = el('div', 'lektioner-gitter');
      app.appendChild(el('div', 'skaerm', [bar([hjemKnap(), laererMini(boble), lydKnap(() => sig(REPLIK.lektioner, boble))]),
        el('div', 'lektioner-holder', [gitter])]));
      sig(REPLIK.lektioner, boble);
      // Ufærdige tegninger fortsættes, hvor barnet slap. Først når den forladte tegnings sidste gem er færdigt (L3).
      let alle = [];
      await afsked;
      await gemUgemt();
      try { alle = await Gem.alle(); } catch (e) { visFejl(e); }
      for (const lek of lektionerEgneFoerst()) {
        const kladde = nyeste(alle.find((r) => r.slags === 'trin' && r.motiv === lek.id && !r.faerdig)) || null;
        const kort = knap('flise lektion-kort ' + lek.tema, lek.navn, [el('div', 'mini', [billede(lek.billede, 'lag')]),
          niveauPrikker(lek.niveau)], () => (kladde ? aabnLektionsTegning(lek, kladde) : visValg(lek)));
        if (kladde) kort.appendChild(el('span', 'maerke', [ikon('pensel')]));
        gitter.appendChild(kort);
      }
    });
  }

  function visValg(lek) {
    skift('valg', () => {
      const boble = el('div', 'boble lille');
      app.appendChild(el('div', 'skaerm', [
        bar([hjemKnap(), laererMini(boble), lydKnap(() => sig(REPLIK.valg, boble))]),
        el('div', 'valg-raekke', [
          knap('valgkort valg-papir', 'Tegn på papir', [tegning('papir')], () => visLektion(nySession(lek, null, true))),
          knap('valgkort valg-ipad', 'Tegn på iPad', [tegning('ipad')], () => visLektion(nySession(lek, null, false))),
        ]),
      ]));
      sig(REPLIK.valg, boble);
    });
  }

  // Én lektionstegning fra trin til vis frem. Gemmekøen er fælles for skærmene, så et gem fra trinene aldrig kan lande
  // efter et nyere fra farvningen. På papir gemmes intet (barnet tegner på et rigtigt papir).
  function nySession(lek, rec, paaPapir) {
    const s = { lek, paaPapir, rec: rec ? JSON.parse(JSON.stringify(rec)) : null };
    s.gemmer = lavGemmer(() => s.rec);
    s.sikr = () => { if (!s.rec) s.rec = Gem.nyTegning(lek.id, 'trin'); return s.rec; };
    return s;
  }
  // En gemt lektionstegning: færdig → vis frem; farvet → farv videre; ellers trinene forfra med barnets streger.
  function aabnLektionsTegning(lek, rec) {
    const s = nySession(lek, rec, false);
    if (s.rec.faerdig) visVis(s, false);
    else if (Object.keys(s.rec.felter).length) visFarv(s);
    else visLektion(s);
  }
  // Gemmer, når appen lægges væk, og fjerner lytteren igen. Svarer med fjern-funktionen.
  function gemVedSkjul(s) {
    const vedSkjul = () => { if (document.visibilityState === 'hidden') s.gemmer.gemNu(); };
    document.addEventListener('visibilitychange', vedSkjul);
    return () => document.removeEventListener('visibilitychange', vedSkjul);
  }

  // Et dobbelttryk på ✓ springer ikke et trin over og trykker ikke Farvs ✓: når et trin eller Farv vises, tager ✓ først
  // imod efter DOBBELTTRYK_PAUSE ms (spaerKnap).
  const DOBBELTTRYK_PAUSE = 400;
  function visLektion(s) {
    skift('lektion', () => {
      const lek = s.lek;
      let trin = 0;
      const guide = Laer.lavGuide(lek, s.paaPapir);
      const tavle = el('div', 'tavle', [guide.svg]);
      let canvas = null;
      let pensel = null;
      if (!s.paaPapir) {
        canvas = el('canvas', 'lag lag-pensel');
        canvas.setAttribute('aria-label', 'Tegn her');
        tavle.appendChild(canvas);
        pensel = Tegn.lavPensel(canvas, {
          vaerktoej: () => 'pensel',
          farve: () => Laer.BLAEK,
          bredde: () => Laer.STREG,
          kunPenTegner: () => indst.kunPenTegner,
          streger: () => (s.rec ? s.rec.streger : []),
          vedStreg: (st) => { s.sikr().streger.push(st); s.gemmer.planlaeg(); },
          vedSpand: () => {},
          vedViskTryk: () => false,
        });
      }
      const holder = el('div', 'holder', [tavle]);
      const prikker = el('div', 'prikker');
      prikker.setAttribute('aria-hidden', 'true');
      const boble = el('div', 'boble');
      const replik = () => lek.trin[trin].replik;
      function visTrin() {
        prikker.replaceChildren(...lek.trin.map((_, i) => el('i', i < trin ? 'gjort' : i === trin ? 'nu' : '')));
        guide.vis(trin);
        spaerKnap(naeste, DOBBELTTRYK_PAUSE);
        sig(replik(), boble);
        guide.spil().catch(visFejl);
      }
      const knapper = [knap('igen', 'Vis stregen igen', [ikon('igen')], () => {
        guide.vis(trin);
        guide.spil().catch(visFejl);
      })];
      if (pensel) {
        knapper.push(knap('fortryd', 'Fortryd', [ikon('fortryd')], () => {
          if (!s.rec || !s.rec.streger.length) return;
          s.rec.streger.pop();
          pensel.tegnIgen();
          s.gemmer.planlaeg();
        }));
      }
      const naeste = knap('ok', 'Næste', [ikon('ok')], () => {
        if (trin < lek.trin.length - 1) { trin++; visTrin(); return; }
        if (s.paaPapir) visVis(s, true); else visFarv(s);
      });
      knapper.push(naeste);
      const side = el('div', 'side', [billede(LAERER[laerer()].billede, 'maskot peger'), boble, el('div', 'knapper', knapper)]);
      app.appendChild(el('div', 'skaerm', [bar([hjemKnap(), prikker, lydKnap(() => sig(replik(), boble))]),
        el('div', 'lektion-gitter', [holder, side])]));
      const ro = hold54(holder, tavle, 8, (w, h) => { if (canvas && Tegn.saetStoerrelse(canvas, w, h)) pensel.tegnIgen(); });
      if (pensel) pensel.tegnIgen();
      visTrin();
      const fjernSkjul = gemVedSkjul(s);
      rydOp = () => {
        guide.stop();
        ro.disconnect();
        if (pensel) pensel.fjern();
        fjernSkjul();
        return s.gemmer.vedAfsked();
      };
    });
  }

  // Barnet farver sin egen tegning: spanden fylder inden for barnets streger og lektionens (usynlige) streger.
  function visFarv(s) {
    skift('farv', () => {
      const lek = s.lek;
      const streger = () => (s.rec ? s.rec.streger : []);
      const fyld = Laer.lavFyld(lek, streger());
      if (s.rec) fyld.afspil(s.rec.felter);
      fyld.canvas.className = 'lag';
      const blaek = el('canvas', 'lag lag-pensel');
      blaek.setAttribute('aria-label', 'Tryk for at farve');
      const tavle = el('div', 'tavle', [fyld.canvas, Laer.svagGuide(lek), blaek]);
      const handlinger = [];
      let farve = LAER_FARVER[0];
      const pensel = Tegn.lavPensel(blaek, {
        vaerktoej: () => 'spand',
        farve: () => farve,
        bredde: () => Laer.STREG,
        kunPenTegner: () => indst.kunPenTegner,
        streger,
        vedStreg: () => {},
        vedSpand: (cx, cy) => {
          const r = blaek.getBoundingClientRect();
          if (!r.width || !r.height) return;
          const k = fyld.fyld((cx - r.left) / r.width * Laer.W, (cy - r.top) / r.height * Laer.H, farve);
          if (!k) return;
          const rec = s.sikr();
          const foer = rec.felter[k] || null;
          if (foer === farve) return;
          rec.felter[k] = farve;
          handlinger.push({ k, foer });
          s.gemmer.planlaeg();
        },
        vedViskTryk: () => false,
      });
      const farveKnapper = LAER_FARVER.map((f) => {
        const prik = el('i');
        prik.style.background = f;
        const b = knap('farve', 'Farve', [prik], () => {
          farve = f;
          farveKnapper.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        });
        b.dataset.farve = f;
        b.setAttribute('aria-pressed', String(f === farve));
        return b;
      });
      const boble = el('div', 'boble lille');
      const fortryd = knap('fortryd', 'Fortryd', [ikon('fortryd')], () => {
        const h = handlinger.pop();
        if (!h || !s.rec) return;
        if (h.foer) s.rec.felter[h.k] = h.foer; else delete s.rec.felter[h.k];
        fyld.saet(h.k, h.foer);
        s.gemmer.planlaeg();
      });
      const faerdig = knap('ok', 'Færdig', [ikon('ok')], async () => {
        if (!s.rec) { visVis(s, true); return; }
        s.rec.faerdig = true;
        if (!(await s.gemmer.gemNu())) { s.rec.faerdig = false; return; }   // ikke gemt: bliv, ⚠ viser hvorfor
        if (skaerm === 'farv') visVis(s, true);
      });
      spaerKnap(faerdig, DOBBELTTRYK_PAUSE);
      const holder = el('div', 'holder', [tavle]);
      app.appendChild(el('div', 'skaerm', [bar([hjemKnap(), laererMini(boble), lydKnap(() => sig(lek.farv, boble))]),
        el('div', 'farv-gitter', [holder, el('div', 'side', [el('div', 'palet', farveKnapper), el('div', 'knapper', [fortryd, faerdig])])])]));
      const ro = hold54(holder, tavle, 8, (w, h) => { if (Tegn.saetStoerrelse(blaek, w, h)) pensel.tegnIgen(); });
      pensel.tegnIgen();
      sig(lek.farv, boble);
      const fjernSkjul = gemVedSkjul(s);
      rydOp = () => {
        ro.disconnect();
        pensel.fjern();
        fjernSkjul();
        return s.gemmer.vedAfsked();
      };
    });
  }

  // Vis frem: en film af tegningen i en træramme. På papir (eller uden streger): lektionens film og mål-billedet.
  function visVis(s, fejr) {
    skift('vis', () => {
      const lek = s.lek;
      const egen = !s.paaPapir && !!s.rec && s.rec.streger.length > 0;
      const film = el('canvas', 'lag');
      film.setAttribute('role', 'img');
      film.setAttribute('aria-label', 'Din tegning');
      const tavle = el('div', 'tavle ramme', [film]);
      const holder = el('div', 'holder', [tavle]);
      let streger = Laer.somStreger(lek);
      let fyld = null;
      let klar = Promise.resolve();
      if (egen) {
        const f = Laer.lavFyld(lek, s.rec.streger);
        f.afspil(s.rec.felter);
        streger = s.rec.streger;
        fyld = f.canvas;
      } else {
        const maal = billede(lek.billede);
        // Kan mål-billedet ikke hentes, siger billede() det allerede med en tydelig tekst, og filmen spiller uden
        // farverne. Er det hentet alligevel, bruges det: Safari afviser af og til decode() for et billede, der godt
        // kan tegnes. decode()'s egen fejl er uklar og må ikke skjule den tydelige (L-3).
        klar = (maal.decode ? maal.decode() : Promise.resolve()).then(() => { fyld = maal; },
          () => { if (maal.naturalWidth) fyld = maal; });
      }
      let filmen = null;
      const spil = () => {
        if (filmen) filmen.stop();
        filmen = Laer.spilFilm(film, streger, fyld);
      };
      const boble = el('div', 'boble');
      const knapper = [knap('spil', 'Se filmen igen', [ikon('spil')], spil)];
      if (egen) knapper.push(knap('galleri-knap', 'Mine tegninger', [ikon('tegninger')], () => visGalleri(s.rec.id)));
      const side = el('div', 'side', [billede(LAERER[laerer()].billede, 'maskot' + (fejr ? ' jubler' : '')), boble,
        el('div', 'knapper', knapper)]);
      app.appendChild(el('div', 'skaerm', [bar([hjemKnap(), el('span'), lydKnap(() => sig(egen ? REPLIK.vis : REPLIK.papir, boble))]),
        el('div', 'vis-gitter', [holder, side])]));
      // Træets kant (22 px) ligger uden for tavlen. Skifter størrelsen (fx iPad'en vendes), spiller filmen igen.
      let klarTil = false;
      const ro = hold54(holder, tavle, 28, (w, h) => { if (Tegn.saetStoerrelse(film, w, h) && klarTil) spil(); });
      klar.then(() => { klarTil = true; if (skaerm === 'vis') spil(); });
      sig(egen ? REPLIK.vis : REPLIK.papir, boble);
      if (fejr) fest();
      rydOp = () => {
        if (filmen) filmen.stop();
        ro.disconnect();
        return s.gemmer.vedAfsked();
      };
    });
  }

  // ---------- vælg tema ----------
  function visTemaer() {
    skift('temaer', () => {
      app.appendChild(el('div', 'topbar', [hjemKnap()]));
      const gitter = el('div', 'gitter');
      const orden = TEMAER.slice().sort((a, b) => (a.id === indst.tema ? -1 : 0) - (b.id === indst.tema ? -1 : 0));
      for (const t of orden) {
        const info = nyMotivInfo(t.motiv) || M.farvelaeg.find((m) => m.tema === t.id);
        if (!info) continue;
        gitter.appendChild(motivFlise(info, null, t.navn, () => visTegninger(t.id)));
      }
      app.appendChild(gitter);
    });
  }

  // ---------- vælg tegning ----------
  function visTegninger(tema) {
    skift('tegninger', async () => {
      app.appendChild(el('div', 'topbar', [knap('hjem', 'Tilbage', [ikon('tilbage')], visTemaer)]));
      const gitter = el('div', 'gitter');
      app.appendChild(gitter);
      // Kan tegningerne ikke hentes, vises motiverne alligevel (uden kladder), og fejlen vises med ⚠. Først når den
      // forladte tegnings sidste gem er færdigt, ellers kan en ældre kladde blive læst (L3).
      let alle = [];
      await afsked;
      await gemUgemt();
      try { alle = await Gem.alle(); } catch (e) { visFejl(e); }
      const s = Gem.synligeMotiver(M.farvelaeg, Gem.antalFaerdige(alle), indst.tema, indst.visAlle);
      for (const info of s.synlige.filter((m) => m.tema === tema)) {
        const kladde = nyeste(alle.find((r) => r.motiv === info.id && r.slags === 'farvelaeg' && !r.faerdig)) || null;
        const f = motivFlise(info, kladde, info.navn, () => visFarvelaeg(info, kladde));
        const prikker = el('span', 'niveau');
        for (let i = 0; i < info.niveau; i++) prikker.appendChild(el('i'));
        f.appendChild(prikker);
        gitter.appendChild(f);
      }
      if (s.gaver.some((m) => m.tema === tema)) {
        const gave = el('div', 'flise gave', [ikon('gave')]);
        gave.setAttribute('role', 'img');
        gave.setAttribute('aria-label', 'En gave om ' + s.tilNaesteGave + ' tegninger');
        const prikker = el('span', 'niveau');
        for (let i = 0; i < s.tilNaesteGave; i++) prikker.appendChild(el('i'));
        gave.appendChild(prikker);
        gitter.appendChild(gave);
      }
    });
  }

  // ---------- farvelæg ----------
  function visFarvelaeg(info, kladde) {
    skift('farvelaeg', async () => {
      // Kan motivet ikke hentes (uden net, 404, intet svar), lægger skift() nødfladen med Hjem på; ⚠ viser hvorfor (G3).
      const motiv = await Tegn.hentMotiv(info);
      let rec = kladde ? JSON.parse(JSON.stringify(kladde)) : null;
      const handlinger = [];
      let vaerktoej = 'spand';
      let farve = FARVER[0];
      let bredde = TYKKELSER[1];

      const fyld = Tegn.fyldLag(motiv, rec ? rec.felter : {}, false);
      const canvas = el('canvas', 'lag lag-pensel');
      canvas.setAttribute('aria-label', 'Tegnefladen');
      const streg = Tegn.stregLag(motiv);
      const papir = el('div', 'papir', [fyld, canvas, streg]);
      const midte = el('div', 'midte', [papir]);

      const sikr = () => { if (!rec) rec = Gem.nyTegning(info.id, 'farvelaeg'); return rec; };
      const gemmer = lavGemmer(() => rec);
      const gemNu = gemmer.gemNu;
      const planlaegGem = gemmer.planlaeg;
      function saetFelt(id, ny) {
        const r = sikr();
        const foer = r.felter[id] || null;
        if (foer === ny) return;
        if (ny) r.felter[id] = ny; else delete r.felter[id];
        Tegn.farvFelt(fyld, id, ny);
        handlinger.push({ type: 'fyld', id, foer, efter: ny });
        planlaegGem();
      }

      const pensel = Tegn.lavPensel(canvas, {
        vaerktoej: () => vaerktoej,
        farve: () => farve,
        bredde: () => bredde,
        kunPenTegner: () => indst.kunPenTegner,
        streger: () => (rec ? rec.streger : []),
        vedStreg: (s) => { sikr().streger.push(s); handlinger.push({ type: 'streg' }); planlaegGem(); },
        vedSpand: (x, y) => {
          const id = Tegn.feltVed(fyld, x, y);
          if (id) saetFelt(id, farve === 'regnbue' ? KLARE[Math.floor(Math.random() * KLARE.length)] : farve);
        },
        vedViskTryk: (x, y) => {
          const id = Tegn.feltVed(fyld, x, y);
          if (!id || !rec || !rec.felter[id]) return false;
          saetFelt(id, null);
          return true;
        },
      });

      function fortryd() {
        const h = handlinger.pop();
        if (!h || !rec) return;
        if (h.type === 'fyld') {
          if (h.foer) rec.felter[h.id] = h.foer; else delete rec.felter[h.id];
          Tegn.farvFelt(fyld, h.id, h.foer);
        } else {
          rec.streger.pop();
          pensel.tegnIgen();
        }
        planlaegGem();
      }

      // venstre søjle: hjem, fortryd, værktøjer, tykkelse, færdig
      const vKnapper = {};
      function vaelgVaerktoej(navn) {
        vaerktoej = navn;
        for (const [k, b] of Object.entries(vKnapper)) b.setAttribute('aria-pressed', String(k === navn));
        document.body.dataset.vaerktoej = navn;
      }
      const vaerktoejer = el('div', 'vaerktoejer');
      vaerktoejer.appendChild(hjemKnap());
      vaerktoejer.appendChild(knap('fortryd', 'Fortryd', [ikon('fortryd')], fortryd));
      for (const [navn, label] of [['spand', 'Fyld'], ['pensel', 'Pensel'], ['visk', 'Viskelæder']]) {
        vKnapper[navn] = knap('vaerktoej', label, [ikon(navn)], () => vaelgVaerktoej(navn));
        vaerktoejer.appendChild(vKnapper[navn]);
      }
      const tKnapper = TYKKELSER.map((t, i) => {
        const prik = el('i');
        prik.style.width = prik.style.height = (8 + i * 9) + 'px';
        const b = knap('tyk', ['Tynd', 'Mellem', 'Tyk'][i], [prik], () => {
          bredde = t;
          tKnapper.forEach((x, j) => x.setAttribute('aria-pressed', String(i === j)));
          if (vaerktoej === 'spand') vaelgVaerktoej('pensel');
        });
        b.setAttribute('aria-pressed', String(t === bredde));
        return b;
      });
      vaerktoejer.appendChild(el('div', 'tykkelser', tKnapper));
      vaerktoejer.appendChild(knap('faerdig', 'Færdig', [ikon('ok')], async () => {
        if (!rec) { visForside(); return; }
        rec.faerdig = true;
        if (!(await gemNu())) { rec.faerdig = false; return; }   // ikke gemt: bliv på tegningen, ⚠ viser hvorfor
        // Barnet trykkede Hjem, mens der blev gemt, eller ✓ blev trykket to gange (festen kører allerede).
        if (skaerm !== 'farvelaeg' || festTimer) return;
        fest();
        festTimer = setTimeout(() => visGalleri(rec.id), 1400);
      }));

      // højre søjle: farverne
      const farveKnapper = FARVER.map((f) => {
        const prik = el('i', f === 'regnbue' ? 'regnbue' : '');
        if (f !== 'regnbue') prik.style.background = f;
        const b = knap('farve', f === 'regnbue' ? 'Regnbue' : 'Farve', [prik], () => {
          farve = f;
          farveKnapper.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          if (vaerktoej === 'visk') vaelgVaerktoej('pensel');
        });
        b.setAttribute('aria-pressed', String(f === farve));
        return b;
      });
      const farver = el('div', 'farver', farveKnapper);

      app.appendChild(el('div', 'farvelaeg', [vaerktoejer, midte, farver]));
      vaelgVaerktoej('spand');

      // papiret holder 5:4 og så stort som muligt; canvas tegnes igen ved ny størrelse
      function tilpas() {
        const r = midte.getBoundingClientRect();
        const w = Math.max(50, Math.min(r.width, r.height * 1.25));
        papir.style.width = w + 'px';
        papir.style.height = (w * 0.8) + 'px';
        if (Tegn.saetStoerrelse(canvas, w, w * 0.8)) pensel.tegnIgen();
      }
      const ro = new ResizeObserver(() => requestAnimationFrame(tilpas));
      ro.observe(midte);
      tilpas();
      pensel.tegnIgen();

      const vedSkjul = () => { if (document.visibilityState === 'hidden') gemNu(); };
      const vedTast = (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); fortryd(); } };
      document.addEventListener('visibilitychange', vedSkjul);
      document.addEventListener('keydown', vedTast);
      rydOp = () => {
        const gemt = gemmer.vedAfsked();
        ro.disconnect();
        pensel.fjern();
        document.removeEventListener('visibilitychange', vedSkjul);
        document.removeEventListener('keydown', vedTast);
        return gemt;
      };
    });
  }

  function fest() {
    const lag = el('div', 'fest');
    lag.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 60; i++) {
      const s = el('i');
      s.style.left = (Math.random() * 100) + 'vw';
      s.style.background = KLARE[i % KLARE.length];
      s.style.animationDelay = (Math.random() * 0.5) + 's';
      s.style.transform = 'rotate(' + Math.round(Math.random() * 360) + 'deg)';
      lag.appendChild(s);
    }
    document.body.appendChild(lag);
    setTimeout(() => lag.remove(), 2200);
  }

  // ---------- mine tegninger (en opslagstavle med farvelægninger og tegninger fra «Tegn med mig») ----------
  // En lektionstegning vises kun, når lektionen findes i denne udgave; ellers bliver den liggende urørt i lageret.
  function galleriFlise(r) {
    if (r.slags === 'trin') {
      const lek = laerKlar() ? lektion(r.motiv) : null;
      return lek && knap('flise', lek.navn, [Laer.lavMini(lek, r, visFejl)], () => aabnLektionsTegning(lek, r));
    }
    const info = r.slags === 'farvelaeg' ? nyMotivInfo(r.motiv) : null;
    return info && motivFlise(info, r, info.navn, () => visFarvelaeg(info, r));
  }
  function visGalleri(nyId) {
    skift('galleri', async () => {
      app.appendChild(el('div', 'topbar', [hjemKnap()]));
      const gitter = el('div', 'gitter');
      app.appendChild(el('div', 'vaeg', [gitter]));
      await afsked;                         // den forladte tegnings sidste gem først (L3)
      await gemUgemt();
      const fliser = [];
      for (const gemt of await Gem.alle()) {
        const r = nyeste(gemt);
        const f = galleriFlise(r);
        if (!f) continue;
        if (!r.faerdig) f.appendChild(el('span', 'maerke', [ikon('pensel')]));
        if (r.id === nyId) f.classList.add('ny');
        fliser.push(f);
      }
      if (!fliser.length) {
        const tom = el('div', 'tom', [ikon('tegninger')]);
        tom.setAttribute('aria-label', 'Ingen tegninger endnu');
        gitter.appendChild(tom);
        return;
      }
      fliser.forEach((f) => gitter.appendChild(f));
    });
  }

  // ---------- opstart ----------
  if ('serviceWorker' in navigator) {
    const registrering = navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    // Med «Bloker alle cookies» afvises også service workeren (SecurityError). Cookie-beskeden siger, hvad man gør, og
    // R4-2 beskytter den: den vises som vigtig, og efterGem() ophæver ikke beskyttelsen, mens der kun gemmes i
    // hukommelsen. En senere uvigtig fejl kan derfor ikke overskrive den; særtilfældet her skriver blot fejlen i
    // konsollen uden at prøve at vise den (cr-6).
    registrering.catch((e) => { if (Gem.status.kunHukommelse) console.error(e); else visFejl(e); });
    // iPadOS genoptager en hjemmeskærms-app uden at indlæse den igen, så browseren ser aldrig selv efter en ny udgave:
    // spørg, hver gang appen kommer frem. Uden net afvises update(); det er normalt og giver intet ⚠.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      registrering.then((reg) => reg.update()).catch(() => null);
    });
    let harController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!harController) { harController = true; return; }   // første installation: intet at genindlæse
      genindlaesVedForside = true;
      if (skaerm === 'forside') genindlaesNaarGemt('forside');
    });
  }
  // Kommer appen frem igen (fx efter at en voksen har frigjort plads), prøves tegninger, der ikke blev gemt, igen.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') gemUgemt(); });
  Gem.bedOmVedvarende().catch(() => null);
  window.addEventListener('error', (e) => visFejl(e.error || e.message));
  window.addEventListener('unhandledrejection', (e) => visFejl(e.reason));
  // Kan IndexedDB ikke åbnes, gemmes kun i hukommelsen, og alt er væk, når appen lukkes: det skal en voksen se straks,
  // og en senere fejl (fx et motiv, der ikke kan hentes uden net) må ikke erstatte beskeden (vigtig, R4-2).
  Gem.aabn().then(() => {
    if (!Gem.status.kunHukommelse) return;
    visFejl(new Error('Tegningerne kan ikke gemmes på denne enhed, så de forsvinder, når appen lukkes. ' +
      'Slå «Bloker alle cookies» fra (Indstillinger > Safari), og brug ikke privat browsing.' +
      (Gem.status.fejl ? ' (' + Gem.status.fejl + ')' : '')), true);
  }, visFejl);
  visForside();
})();
