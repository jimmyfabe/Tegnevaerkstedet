// Tester det falske IndexedDB (test/falsk-idb.js) selv: de andre tests hviler på, at det holder IndexedDB's rækkefølge.
'use strict';
const assert = require('assert');
const { lavFalskIdb } = require('./falsk-idb.js');

let ok = 0;
async function t(navn, fn) {
  try { await fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}
// Windows' timer kan runde hver setTimeout op til ca. 16 ms, så faste ventetider er rigelige, og svar ventes på.
const vent = (ms) => new Promise((ok) => setTimeout(ok, ms || 100));
async function ventPaa(betingelse) {
  for (let i = 0; i < 100 && !betingelse(); i++) await vent(10);
}
function aabn(idb) {
  return new Promise((ok) => { const req = idb.open(); req.onsuccess = () => ok(req.result); });
}

(async () => {
  await t('cr-5: fejler to anmodninger i samme skrivning, starter de næste skrivninger stadig (den afsluttes kun én gang)', async () => {
    const db = await aabn(lavFalskIdb());
    const s1 = db.transaction('tegninger', 'readwrite').objectStore();
    s1.put(undefined);                        // v.id kaster TypeError: anmodningen fejler …
    s1.put(undefined);                        // … og en til i samme transaktion
    const svar = [];
    for (const id of ['a', 'b']) {
      db.transaction('tegninger', 'readwrite').objectStore().put({ id }).onsuccess = () => svar.push(id);
    }
    await ventPaa(() => svar.length === 2);
    assert.deepStrictEqual(svar, ['a', 'b'], 'en skrivning i køen startede aldrig');
  });

  // IndexedDB: en læsning starter først, når de skrivninger, der var oprettet før den, er færdige. Læsninger venter ikke
  // på hinanden, og en læsning, der er oprettet før skrivningen, venter ikke på den (cr-4, sec-F4, ui-F4).
  await t('cr-4: en læsning venter på en ældre skrivning, der hænger; en læsning oprettet før skrivningen gør ikke', async () => {
    const idb = lavFalskIdb();
    const db = await aabn(idb);
    const tidlig = db.transaction('tegninger', 'readonly');
    idb.txHæng = true;
    db.transaction('tegninger', 'readwrite').objectStore().put({ id: 'x' });   // skrivningen hænger …
    idb.txHæng = false;                                                     // … og holdes, til slipTx()
    const svar = {};
    const laes = (navn, tx) => {
      const req = tx.objectStore().getAll();
      req.onsuccess = () => { svar[navn] = req.result.map((v) => v.id); };
    };
    laes('tidlig', tidlig);
    laes('sen1', db.transaction('tegninger', 'readonly'));
    laes('sen2', db.transaction('tegninger', 'readonly'));
    await vent();
    assert.deepStrictEqual(svar, { tidlig: [] }, 'en læsning så forbi den hængende skrivning, eller en ventede uden grund');
    idb.slipTx();
    await ventPaa(() => svar.sen1 && svar.sen2);
    assert.deepStrictEqual(svar, { tidlig: [], sen1: ['x'], sen2: ['x'] });
  });

  console.log((process.exitCode ? '✗' : '✓') + ' test-falsk-idb: ' + ok + ' ok');
})();
