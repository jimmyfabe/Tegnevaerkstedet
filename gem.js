// gem.js — pigernes tegninger (IndexedDB) og indstillinger (localStorage).
// Det er pigernes ENESTE kopi: ændres strukturen, så hæv FORMAT, skriv en migrering i MIGRERINGER og en test i
// test/test-gem.js. Rene funktioner (uden browser) testes i Node; uden IndexedDB gemmes kun i hukommelsen.
(function (rod) {
  'use strict';

  const FORMAT = 1;                         // tegningernes dataformat
  const DB_NAVN = 'tegnevaerk';
  const DB_VERSION = 1;
  const STORE = 'tegninger';
  const INDST_NOEGLE = 'tv_indstillinger_v1';
  const STANDARD_INDST = { format: 1, tema: null, visAlle: false, kunPenTegner: true };
  // Tegningernes slags: 'farvelaeg' er en farvelægning (motiv = motivets id). 'trin' er en tegning fra «Tegn med mig»
  // (motiv = lektionens id i lektioner.js); dens felter har laer.js' nøgler («p» + indeks), som er bundet til lektionens
  // geometri (test/test-lektion-geometri.js). Navnet 'trin' har stået her fra v0.2.10 og står nu i gemte tegninger.
  const SLAGS = ['farvelaeg', 'trin'];
  const VAERKTOEJ = ['pensel', 'visk'];
  const FARVE_RE = /^#[0-9a-f]{6}$/i;
  const GAVE_HVER = 3;                      // en ny gave-tegning for hver 3. færdige tegning
  // Så længe ventes der på, at IndexedDB åbner, og på en transaktion (testene sætter dem ned).
  const TIDSGRAENSE = { aabnMs: 8000, transaktionMs: 10000 };

  // Migreringer: MIGRERINGER[n] løfter en tegning fra format n til n + 1. Ingen endnu.
  const MIGRERINGER = {};

  function nyId(nu) {
    return nu.toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function nyTegning(motiv, slags, nu) {
    if (typeof motiv !== 'string' || !motiv) throw new Error('nyTegning: motiv mangler');
    if (!SLAGS.includes(slags)) throw new Error('nyTegning: ukendt slags ' + slags);
    const tid = typeof nu === 'number' ? nu : Date.now();
    return { format: FORMAT, id: nyId(tid), slags, motiv, oprettet: tid, aendret: tid, faerdig: false,
      felter: {}, streger: [] };
  }

  // En streg: { vaerktoej: 'pensel'|'visk', farve: '#rrggbb'|'regnbue', bredde: tal, pkt: [x, y, tryk, x, y, tryk, …] }
  // i motivets koordinater (0–1000 × 0–800). Returnerer en renset kopi eller null.
  function rensStreg(s) {
    if (!s || typeof s !== 'object') return null;
    if (!VAERKTOEJ.includes(s.vaerktoej)) return null;
    if (!(typeof s.farve === 'string' && (FARVE_RE.test(s.farve) || s.farve === 'regnbue'))) return null;
    if (!(typeof s.bredde === 'number' && s.bredde > 0 && s.bredde <= 200)) return null;
    if (!Array.isArray(s.pkt) || s.pkt.length < 3 || s.pkt.length % 3 !== 0) return null;
    if (!s.pkt.every((v) => typeof v === 'number' && isFinite(v))) return null;
    return { vaerktoej: s.vaerktoej, farve: s.farve, bredde: s.bredde, pkt: s.pkt.slice() };
  }

  // Løfter en gemt tegning til det nuværende FORMAT. Returnerer null, hvis den ikke kan læses (den slettes ikke —
  // den bliver liggende i databasen og vises bare ikke), og { fremtid: true }, hvis den er fra en nyere app.
  function migrerTegning(raa) {
    if (!raa || typeof raa !== 'object' || typeof raa.id !== 'string') return null;
    let rec = Object.assign({}, raa);
    let format = typeof rec.format === 'number' ? rec.format : 1;
    if (format > FORMAT) return { fremtid: true, id: rec.id };
    while (format < FORMAT) {
      const m = MIGRERINGER[format];
      if (!m) return null;
      rec = m(rec);
      format++;
      rec.format = format;
    }
    if (!SLAGS.includes(rec.slags) || typeof rec.motiv !== 'string') return null;
    const felter = {};
    if (rec.felter && typeof rec.felter === 'object') {
      for (const [k, v] of Object.entries(rec.felter)) {
        if (typeof v === 'string' && (FARVE_RE.test(v) || v === 'regnbue')) felter[k] = v;
      }
    }
    rec.felter = felter;
    rec.streger = Array.isArray(rec.streger) ? rec.streger.map(rensStreg).filter(Boolean) : [];
    rec.faerdig = rec.faerdig === true;
    rec.oprettet = typeof rec.oprettet === 'number' ? rec.oprettet : 0;
    rec.aendret = typeof rec.aendret === 'number' ? rec.aendret : rec.oprettet;
    rec.format = FORMAT;
    return rec;
  }

  function laesIndstillinger(tekst) {
    let raa = null;
    try { raa = tekst ? JSON.parse(tekst) : null; } catch (e) { raa = null; }
    const ud = Object.assign({}, STANDARD_INDST);
    if (raa && typeof raa === 'object') {
      if (raa.tema === 'dino' || raa.tema === 'enhjorning') ud.tema = raa.tema;
      if (typeof raa.visAlle === 'boolean') ud.visAlle = raa.visAlle;
      if (typeof raa.kunPenTegner === 'boolean') ud.kunPenTegner = raa.kunPenTegner;
    }
    return ud;
  }

  function antalFaerdige(tegninger) {
    return tegninger.filter((t) => t && t.faerdig).length;
  }

  // Hvilke farvelægninger barnet kan se. Niveau 1–2 altid; niveau 3 er «gaver», der pakkes ud én ad gangen for
  // hver GAVE_HVER færdige tegninger (barnets eget tema først). Aldrig efter tid, og en gave tages aldrig tilbage,
  // fordi antallet af færdige tegninger kun kan vokse (sletning sker kun i voksenhjørnet).
  // Returnerer { synlige: [motiv], gaver: [motiv] (låste, i rækkefølge), tilNaesteGave: tal|null }.
  function synligeMotiver(motiver, faerdige, tema, visAlle) {
    const alle = motiver.slice();
    if (visAlle) return { synlige: alle, gaver: [], tilNaesteGave: null };
    const gaveListe = alle.filter((m) => m.niveau === 3)
      .map((m, i) => ({ m, i }))
      .sort((a, b) => ((a.m.tema === tema ? 0 : 1) - (b.m.tema === tema ? 0 : 1)) || (a.i - b.i))
      .map((x) => x.m);
    const udpakket = Math.min(gaveListe.length, Math.floor(Math.max(0, faerdige) / GAVE_HVER));
    const aabne = new Set(gaveListe.slice(0, udpakket));
    const synlige = alle.filter((m) => m.niveau !== 3 || aabne.has(m));
    const gaver = gaveListe.slice(udpakket);
    const tilNaesteGave = gaver.length ? GAVE_HVER - (Math.max(0, faerdige) % GAVE_HVER) : null;
    return { synlige, gaver, tilNaesteGave };
  }

  // ---------- lager (IndexedDB; hukommelsen som nødløsning) ----------
  let dbLoefte = null;
  let foersteAabning = true;  // kun det allerførste forsøg i sessionen må falde tilbage til hukommelsen (C1, H1)
  const hukommelse = new Map();
  const status = { kunHukommelse: false, fejl: null };

  function idbAnmodning(req) {
    return new Promise((ok, nej) => {
      req.onsuccess = () => ok(req.result);
      req.onerror = () => nej(req.error || new Error('IndexedDB-fejl'));
    });
  }

  // Kun fejlens navn (fx «UnknownError») til fejlteksterne: browserens egen tekst er engelsk og siger intet til en voksen.
  function fejlNavn(fejl) {
    return (fejl && typeof fejl.name === 'string' && fejl.name) || 'ukendt fejl';
  }

  // Glemmer forbindelsen (hvis det stadig er den), så næste kald åbner en ny.
  function glem(loefte) {
    if (dbLoefte === loefte) dbLoefte = null;
  }

  function aabn() {
    if (dbLoefte) return dbLoefte;
    const maaFaldeTilbage = foersteAabning;
    foersteAabning = false;
    const loefte = new Promise((ok, nej) => {
      const idb = typeof indexedDB !== 'undefined' ? indexedDB : null;
      if (!idb) { status.kunHukommelse = true; ok(null); return; }
      // Kan IndexedDB ikke åbnes ved det allerførste forsøg, gemmes i hukommelsen (appen viser ⚠ ved opstart). Senere
      // afvises kaldet: de gemte tegninger ligger i IndexedDB, og intet nyt må stille ende i hukommelsen.
      const kanIkkeAabne = (fejl) => {
        if (maaFaldeTilbage) { status.kunHukommelse = true; status.fejl = fejlNavn(fejl); ok(null); return; }
        nej(new Error('Lageret kan ikke åbnes igen, så tegningerne kan hverken gemmes eller hentes lige nu. ' +
          'Luk appen helt, og åbn den igen. (' + fejlNavn(fejl) + ')'));
      };
      let req;
      try { req = idb.open(DB_NAVN, DB_VERSION); } catch (e) { kanIkkeAabne(e); return; }
      let afgjort = false;
      // iOS kan lade open hænge uden svar: giv op efter TIDSGRAENSE, og prøv forfra ved næste kald.
      const timer = setTimeout(() => {
        afgjort = true;
        glem(loefte);
        nej(new Error('Tegningerne kunne ikke hentes, fordi lageret ikke svarer. Luk appen helt, og åbn den igen.'));
      }, TIDSGRAENSE.aabnMs);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        if (afgjort) { db.close(); return; }                // svaret kom efter tidsgrænsen: ikke brug den
        afgjort = true;
        clearTimeout(timer);
        // Lukker browseren forbindelsen (iOS: «Connection to Indexed Database server lost»), eller vil en nyere udgave
        // i en anden fane opgradere databasen, så glemmes den, og næste kald åbner en ny.
        db.onclose = () => glem(loefte);
        db.onversionchange = () => { db.close(); glem(loefte); };
        ok(db);
      };
      req.onerror = () => {
        if (afgjort) return;
        afgjort = true;
        clearTimeout(timer);
        kanIkkeAabne(req.error);
      };
      req.onblocked = () => { status.fejl = 'databasen er blokeret af en anden fane'; };
    });
    dbLoefte = loefte;
    loefte.catch(() => glem(loefte));   // en afvist åbning huskes aldrig: næste kald prøver forfra
    return loefte;
  }

  // En død eller lukket forbindelse (iOS mister den, når appen har ligget i baggrunden). Ved en tvungen lukning giver
  // specifikationen transaktionen AbortError (cr-3). Det er sikkert at prøve igen: gem.js afbryder aldrig selv en
  // transaktion, og fuldt lager er QuotaExceededError, som stadig ikke prøves igen.
  function erTabtForbindelse(e) {
    return !!e && (e.name === 'UnknownError' || e.name === 'InvalidStateError' || e.name === 'AbortError');
  }

  // Kører fn(store) i én transaktion på forbindelsen fra loefte (aabn()).
  async function koerTransaktion(loefte, tilstand, fn) {
    const db = await loefte;
    if (!db) return fn(null);
    const tx = db.transaction(STORE, tilstand);
    const faerdig = new Promise((ok, nej) => {
      tx.oncomplete = ok;
      tx.onerror = () => nej(tx.error || new Error('gem fejlede'));
      tx.onabort = () => nej(tx.error || new Error('gem blev afbrudt (fuldt lager?)'));
    });
    // Fejler fn først, er det dens fejl, der kastes; transaktionens afbrydelse bagefter er samme fejl og må ikke
    // blive en ubehandlet afvisning.
    faerdig.catch(() => null);
    const arbejde = (async () => {
      let resultat;
      try {
        resultat = await fn(tx.objectStore(STORE));
      } catch (e) {
        // Afbrydes transaktionen (fx tabt forbindelse), får anmodningen kun AbortError; den rigtige grund kommer
        // bagefter som transaktionens fejl, og den afgør, om der prøves igen (L2).
        if (e && e.name === 'AbortError') await faerdig;
        throw e;
      }
      await faerdig;
      return resultat;
    })();
    // En transaktion, der aldrig bliver færdig, må ikke holde et gem (og dermed Hjem og ✓) hængende: giv op efter
    // tidsgrænsen, og glem forbindelsen, så næste kald åbner en ny. Det frigiver ikke den hængende transaktion: en ny
    // skrivning venter på den (i IndexedDB også på en ny forbindelse) og giver selv op efter tidsgrænsen (A2).
    let timer = null;
    const frist = new Promise((ok, nej) => {
      timer = setTimeout(() => {
        glem(loefte);
        nej(new Error('Lageret svarer ikke, så tegningerne kan hverken gemmes eller hentes lige nu. ' +
          'Luk appen helt, og åbn den igen.'));
      }, TIDSGRAENSE.transaktionMs);
    });
    try {
      return await Promise.race([arbejde, frist]);
    } finally {
      clearTimeout(timer);
    }
  }

  // Kører fn(store) i en transaktion. Er forbindelsen tabt, prøves én gang til med en ny (put, get, getAll og delete
  // tåler at blive gentaget).
  async function transaktion(tilstand, fn) {
    const loefte = aabn();
    try {
      return await koerTransaktion(loefte, tilstand, fn);
    } catch (e) {
      if (!erTabtForbindelse(e)) throw e;
      glem(loefte);
      return koerTransaktion(aabn(), tilstand, fn);
    }
  }

  // Gemmer en tegning. Afviser (Promise.reject), hvis den ikke er gyldig eller ikke kan skrives — fejlen skal vises.
  async function gem(rec) {
    const ren = migrerTegning(rec);
    if (!ren || ren.fremtid) throw new Error('gem: ugyldig tegning');
    return transaktion('readwrite', (store) => {
      if (!store) { hukommelse.set(ren.id, JSON.parse(JSON.stringify(ren))); return ren; }
      return idbAnmodning(store.put(ren)).then(() => ren);
    });
  }

  async function hent(id) {
    const raa = await transaktion('readonly', (store) => (store ? idbAnmodning(store.get(id)) : hukommelse.get(id)));
    const rec = raa ? migrerTegning(raa) : null;
    return rec && !rec.fremtid ? rec : null;
  }

  // Alle læsbare tegninger, nyeste først. Ulæselige og fremtidige springes over (men slettes aldrig).
  async function alle() {
    const raa = await transaktion('readonly', (store) => (store ? idbAnmodning(store.getAll()) : [...hukommelse.values()]));
    return (raa || []).map(migrerTegning).filter((r) => r && !r.fremtid).sort((a, b) => b.aendret - a.aendret);
  }

  async function slet(id) {
    return transaktion('readwrite', (store) => {
      if (!store) { hukommelse.delete(id); return true; }
      return idbAnmodning(store.delete(id)).then(() => true);
    });
  }

  // Seneste ufærdige tegning af et motiv (til «fortsæt, hvor du slap»), ellers null.
  async function kladde(motiv, slags) {
    return (await alle()).find((t) => t.motiv === motiv && t.slags === slags && !t.faerdig) || null;
  }

  function lager() {
    try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch (e) { return null; }
  }

  function indstillinger() {
    const ls = lager();
    let tekst = null;
    try { tekst = ls ? ls.getItem(INDST_NOEGLE) : null; } catch (e) { tekst = null; }
    return laesIndstillinger(tekst);
  }

  function gemIndstillinger(obj) {
    const ren = laesIndstillinger(JSON.stringify(obj));
    const ls = lager();
    if (!ls) throw new Error('indstillinger kan ikke gemmes (intet localStorage)');
    ls.setItem(INDST_NOEGLE, JSON.stringify(ren));
    return ren;
  }

  // Beder browseren om ikke at rydde lageret. Svar: true/false, eller null hvis browseren ikke kan.
  async function bedOmVedvarende() {
    try {
      if (typeof navigator === 'undefined' || !navigator.storage || !navigator.storage.persist) return null;
      if (navigator.storage.persisted && await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    } catch (e) { return null; }
  }

  const Gem = { FORMAT, GAVE_HVER, STANDARD_INDST, nyTegning, rensStreg, migrerTegning, laesIndstillinger,
    antalFaerdige, synligeMotiver, aabn, gem, hent, alle, slet, kladde, indstillinger, gemIndstillinger,
    bedOmVedvarende, status, _MIGRERINGER: MIGRERINGER, _TIDSGRAENSE: TIDSGRAENSE };

  if (typeof module !== 'undefined' && module.exports) module.exports = Gem;
  else rod.Gem = Gem;
})(typeof self !== 'undefined' ? self : this);
