// Et lille falsk IndexedDB til tests i Node — kun det, gem.js bruger: open, objectStoreNames, createObjectStore,
// transaction → objectStore.put/get/getAll/delete, tx.oncomplete/onerror/onabort og db.close/onclose.
// Alle svar kommer asynkront (setTimeout), som i browseren. Dataene deles af alle forbindelser (= «disken»).
// Skrivetransaktioner (readwrite) kører én ad gangen i den rækkefølge, de er oprettet, også på tværs af forbindelser
// (som i IndexedDB): en ny skrivning starter først, når den forrige er færdig eller afbrudt (A2). En læsetransaktion
// (readonly) starter først, når de skrivninger, der var oprettet før den, er færdige; læsninger venter ikke på hinanden
// (cr-4). Forenklet: en skrivning venter ikke på ældre læsninger (de svarer straks, medmindre txHæng holder dem).
//   const idb = lavFalskIdb();
//   idb.hæng = true            → open svarer aldrig
//   idb.tabForbindelse()       → de åbne forbindelser er døde: transaction kaster UnknownError (som iOS)
//   idb.lukForbindelse()       → browseren lukker forbindelserne (onclose); transaction kaster InvalidStateError
//   idb.versionsskift()        → en anden fane vil opgradere databasen (onversionchange)
//   idb.altidTabt = true       → også nye forbindelser er døde
//   idb.aabnFejler = true      → genåbn fejler: open svarer med onerror (UnknownError), som når iOS ikke kan åbne igen
//   idb.txHæng = true          → transaktionen hænger: anmodninger (put, get …) svarer først efter idb.slipTx();
//                                en skrivetransaktion, der hænger, holder også de næste skrive- og læsetransaktioner tilbage
'use strict';

function domFejl(navn, besked) {
  return typeof DOMException === 'function' ? new DOMException(besked, navn) : Object.assign(new Error(besked), { name: navn });
}

function lavFalskIdb() {
  const data = new Map();
  let harStore = false;
  const idb = { data, aabninger: 0, forbindelser: [], hæng: false, altidTabt: false, aabnFejler: false,
    txHæng: false, holdt: [] };

  const skrivere = [];   // skrivetransaktioner, der ikke er færdige, i oprettelsesrækkefølge; kun den første kører
  const laesere = [];    // læsetransaktioner, der venter på ældre skrivninger
  function lavTx(tilstand) {
    let ventende = 0;
    let slut = false;
    const tx = { error: null };
    const skriver = tilstand === 'readwrite';
    const udsat = [];    // anmodninger, der venter på, at transaktionen må starte
    const foran = skriver ? null : skrivere.slice();   // de skrivninger, en læsning skal vente på
    const koerer = () => (skriver ? skrivere[0] === tx : foran.every((w) => !skrivere.includes(w)));
    function afslut() {
      if (slut) return;  // to fejlede anmodninger i samme transaktion må ikke fjerne en anden skrivning fra køen (cr-5)
      slut = true;
      if (!skriver) return;
      skrivere.splice(skrivere.indexOf(tx), 1);
      for (const l of laesere.splice(0)) { if (l.koerer()) l.start(); else laesere.push(l); }   // læsningerne før
      if (skrivere.length) skrivere[0].start();                                                // den næste skrivning
    }
    function tjekFaerdig() {
      setTimeout(() => {
        if (!ventende && !slut && koerer()) { afslut(); if (tx.oncomplete) tx.oncomplete(); }
      }, 0);
    }
    function anmod(fn) {
      const req = { result: undefined, error: null };
      ventende++;
      const svar = () => setTimeout(() => {
        ventende--;
        try { req.result = fn(); } catch (e) {
          req.error = e;
          tx.error = e;
          afslut();
          if (req.onerror) req.onerror();
          if (tx.onabort) tx.onabort();
          return;
        }
        if (req.onsuccess) req.onsuccess();
        tjekFaerdig();
      }, 0);
      // txHæng gælder fra det øjeblik, anmodningen må køre (for en skrivning i kø: når den forrige er færdig).
      const send = () => { if (idb.txHæng) idb.holdt.push(svar); else svar(); };
      if (koerer()) send(); else udsat.push(send);
      return req;
    }
    tx.start = () => { for (const send of udsat.splice(0)) send(); tjekFaerdig(); };
    const kopi = (v) => JSON.parse(JSON.stringify(v));
    const store = {
      put: (v) => anmod(() => { data.set(v.id, kopi(v)); return v.id; }),
      get: (id) => anmod(() => (data.has(id) ? kopi(data.get(id)) : undefined)),
      getAll: () => anmod(() => [...data.values()].map(kopi)),
      delete: (id) => anmod(() => { data.delete(id); }),
    };
    tx.objectStore = () => store;
    tx.koerer = koerer;
    if (skriver) skrivere.push(tx);
    else if (!koerer()) laesere.push(tx);
    tjekFaerdig();
    return tx;
  }

  function lavDb() {
    const db = {
      tabt: idb.altidTabt,
      lukket: false,
      objectStoreNames: { contains: () => harStore },
      createObjectStore() { harStore = true; },
      close() { db.lukket = true; },
      transaction(navn, tilstand) {
        if (db.tabt) throw domFejl('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again');
        if (db.lukket) throw domFejl('InvalidStateError', 'The database connection is closing.');
        return lavTx(tilstand);
      },
    };
    idb.forbindelser.push(db);
    return db;
  }

  idb.open = function () {
    idb.aabninger++;
    const req = { result: null, error: null };
    if (idb.hæng) return req;
    setTimeout(() => {
      if (idb.aabnFejler) {
        req.error = domFejl('UnknownError', 'Internal error opening backing store for indexedDB.open.');
        if (req.onerror) req.onerror();
        return;
      }
      req.result = lavDb();
      if (!harStore && req.onupgradeneeded) req.onupgradeneeded();
      if (req.onsuccess) req.onsuccess();
    }, 0);
    return req;
  };
  idb.tabForbindelse = () => { for (const db of idb.forbindelser) db.tabt = true; };
  idb.lukForbindelse = () => {
    for (const db of idb.forbindelser) { db.lukket = true; if (db.onclose) db.onclose(); }
  };
  idb.versionsskift = () => { for (const db of idb.forbindelser) if (db.onversionchange) db.onversionchange(); };
  idb.slipTx = () => { idb.txHæng = false; for (const svar of idb.holdt.splice(0)) svar(); };
  return idb;
}

module.exports = { lavFalskIdb, domFejl };
