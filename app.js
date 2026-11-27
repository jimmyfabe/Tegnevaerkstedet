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
  };

  let indst = Gem.indstillinger();
  let rydOp = null;           // kaldes, når en skærm forlades (gem, fjern lyttere); svarer med gemmet (et løfte)
  let afsked = Promise.resolve(true);   // gemmet fra den senest forladte skærm: true = gemt (eller intet at gemme)
  let festTimer = null;       // fra ✓ til galleriet; ryddes, når barnet selv skifter skærm
  let skaerm = '';
  let genindlaesVedForside = false;
  // Tegninger, hvis seneste gem fejlede: id → den kopi, der ikke blev gemt. Hjem venter ikke på gemmet, så fejler det
  // efter skærmskiftet, findes tegningen ellers ingen steder (sec-F2). En tegning står her, til et nyere gem af den
  // starter (hvert gem har hele tegningen med; fejler det, kommer dets kopi her i stedet), eller kopien selv er gemt.
  const ugemt = new Map();
  let proeverUgemt = null;    // den igangværende gemUgemt-kørsel
  let antalFelt = null;       // forsidens tal, mens forsiden er fremme
  let antalNr = 0;            // nummeret på den seneste optælling: kun den må skrive tallet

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
  function knap(klasse, label, indhold, fn) {
    const b = el('button', 'knap ' + (klasse || ''), indhold);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('click', (e) => { e.preventDefault(); fn(e); });
    return b;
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
    app.replaceChildren();
    document.body.dataset.skaerm = navn;
    document.body.dataset.tema = indst.tema || 'dino';
    window.scrollTo(0, 0);
    Promise.resolve().then(bygger).catch(visFejl);
  }
  function hjemKnap() { return knap('hjem', 'Hjem', [ikon('hjem')], visForside); }
  // En flise med et motiv som billede (med kladdens farver, hvis der er en).
  function motivFlise(info, rec, label, fn) {
    const b = knap('flise', label, [], fn);
    Tegn.hentMotiv(info).then((motiv) => {
      b.appendChild(Tegn.lavMini(motiv, rec ? rec.felter : {}, rec ? rec.streger : [], visFejl));
    }).catch(visFejl);
    return b;
  }

  // ---------- første gang: vælg dit tema ----------
  function visVaelgEgetTema() {
    skift('eget-tema', () => {
      const raekke = el('div', 'store-kort');
      for (const t of TEMAER.slice(0, 2)) {
        const info = nyMotivInfo(t.motiv);
        if (!info) continue;
        raekke.appendChild(motivFlise(info, null, t.navn, () => {
          try { indst = Gem.gemIndstillinger(Object.assign({}, indst, { tema: t.id })); } catch (e) { visFejl(e); indst.tema = t.id; }
          visForside();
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
  function visForside() {
    const nyUdgave = genindlaesVedForside;
    if (indst.tema) visForsiden(); else visVaelgEgetTema();
    if (nyUdgave) genindlaesNaarGemt(skaerm);
  }
  function visForsiden() {
    skift('forside', async () => {
      const kort = el('div', 'forside-kort');
      kort.appendChild(knap('stort start', 'Farvelæg', [ikon('farve')], visTemaer));
      const antal = el('span', 'antal');
      kort.appendChild(knap('stort galleri', 'Mine tegninger', [ikon('tegninger'), antal], () => visGalleri(null)));
      app.appendChild(kort);
      const v = el('div', 'version');
      v.textContent = self.VERSION || '';
      app.appendChild(v);
      antalFelt = antal;
      await gemUgemt();
      await taelTegninger();
    });
  }
  // Tæller tegningerne til forsidens tal. Overhaler en nyere optælling en ældre, vinder den nyere.
  async function taelTegninger() {
    const felt = antalFelt;
    if (!felt) return;                      // barnet har forladt forsiden
    const nr = ++antalNr;
    const liste = await Gem.alle();
    if (nr === antalNr && felt === antalFelt) felt.textContent = liste.length ? String(liste.length) : '';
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
      // Kan motivet ikke hentes (uden net, 404), får barnet en Hjem-knap i stedet for en tom skærm; ⚠ viser hvorfor (G3).
      let motiv;
      try { motiv = await Tegn.hentMotiv(info); } catch (e) {
        app.appendChild(el('div', 'topbar', [hjemKnap()]));
        throw e;
      }
      let rec = kladde ? JSON.parse(JSON.stringify(kladde)) : null;
      const handlinger = [];
      let vaerktoej = 'spand';
      let farve = FARVER[0];
      let bredde = TYKKELSER[1];
      let gemTimer = null;
      let gemKoe = Promise.resolve(true);
      let ventende = null;    // { kopi }: gemmet, der venter bag det igangværende (kun det seneste står i kø)
      let fejlede = false;    // det seneste gem fejlede: Hjem skal prøve igen, ikke bare svare med fejlen (sec-F2)

      const fyld = Tegn.fyldLag(motiv, rec ? rec.felter : {}, false);
      const canvas = el('canvas', 'lag lag-pensel');
      canvas.setAttribute('aria-label', 'Tegnefladen');
      const streg = Tegn.stregLag(motiv);
      const papir = el('div', 'papir', [fyld, canvas, streg]);
      const midte = el('div', 'midte', [papir]);

      const sikr = () => { if (!rec) rec = Gem.nyTegning(info.id, 'farvelaeg'); return rec; };
      // Gemmer nu. Svarer true, når tegningen er gemt (eller intet var ændret), og false, når gemmet fejlede (⚠ vises).
      // Står der allerede et gem i kø bag det igangværende, får det bare den nyeste kopi (hvert gem gemmer hele
      // tegningen): så venter ✓ højst på ét gem foran sig, ikke på hele køen (A1).
      function gemNu() {
        clearTimeout(gemTimer);
        gemTimer = null;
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
      function planlaegGem() { clearTimeout(gemTimer); gemTimer = setTimeout(gemNu, 800); }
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
        // Et gem, der allerede er i gang, eller et nyt forsøg, hvis det seneste fejlede (fx fuldt lager, der er
        // frigjort siden): et fejlet gemKoe ville ellers bare være svaret, og intet blev prøvet igen (sec-F2).
        const gemt = (gemTimer || fejlede) ? gemNu() : gemKoe;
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

  // ---------- mine tegninger ----------
  function visGalleri(nyId) {
    skift('galleri', async () => {
      app.appendChild(el('div', 'topbar', [hjemKnap()]));
      const gitter = el('div', 'gitter');
      app.appendChild(gitter);
      await afsked;                         // den forladte tegnings sidste gem først (L3)
      await gemUgemt();
      const liste = (await Gem.alle()).filter((r) => r.slags === 'farvelaeg' && nyMotivInfo(r.motiv));
      if (!liste.length) {
        const tom = el('div', 'tom', [ikon('tegninger')]);
        tom.setAttribute('aria-label', 'Ingen tegninger endnu');
        gitter.appendChild(tom);
        return;
      }
      for (const gemt of liste) {
        const r = nyeste(gemt);
        const info = nyMotivInfo(r.motiv);
        const f = motivFlise(info, r, info.navn, () => visFarvelaeg(info, r));
        if (!r.faerdig) f.appendChild(el('span', 'maerke', [ikon('pensel')]));
        if (r.id === nyId) f.classList.add('ny');
        gitter.appendChild(f);
      }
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
