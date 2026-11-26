// Tester gem.js' lager med IndexedDB-stubbe (test/falsk-idb.js): når IndexedDB ikke kan åbnes, hænger eller mister
// forbindelsen. Hvert tilfælde får sin egen, friske gem.js (modulet husker forbindelsen).
'use strict';
const assert = require('assert');
const path = require('path');
const { lavFalskIdb, domFejl } = require('./falsk-idb.js');

const GEM = path.join(__dirname, '..', 'gem.js');
function friskGem(idb) {
  global.indexedDB = idb;
  delete require.cache[require.resolve(GEM)];
  return require(GEM);
}

let ok = 0;
async function t(navn, fn) {
  try { await fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

(async () => {
  await t('C1: kaster indexedDB.open, meldes det i Gem.status (appen viser ⚠), og der gemmes i hukommelsen', async () => {
    const Gem = friskGem({ open() { throw domFejl('SecurityError', 'The operation is insecure.'); } });
    assert.strictEqual(await Gem.aabn(), null);
    assert.strictEqual(Gem.status.kunHukommelse, true);
    assert.match(String(Gem.status.fejl), /SecurityError|insecure/);
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 1);
    await Gem.gem(r);
    assert.deepStrictEqual((await Gem.alle()).map((x) => x.id), [r.id]);
  });

  await t('C1: en virkende IndexedDB giver ingen advarsel', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 1);
    await Gem.gem(r);
    assert.strictEqual(Gem.status.kunHukommelse, false);
    assert.ok(idb.data.has(r.id), 'tegningen blev ikke skrevet til IndexedDB');
  });

  // Afgøres et løfte inden for ms? → 'ok' | 'afvist: …' | 'hænger'
  const inden = (p, ms) => Promise.race([p.then(() => 'ok', (e) => 'afvist: ' + (e && e.message)),
    new Promise((ok) => setTimeout(() => ok('hænger'), ms))]);

  await t('C2: tidsgrænsen for at åbne IndexedDB er højst 8 s', () => {
    const Gem = friskGem(lavFalskIdb());
    assert.ok(Gem._TIDSGRAENSE && Gem._TIDSGRAENSE.aabnMs > 0 && Gem._TIDSGRAENSE.aabnMs <= 8000,
      'ingen tidsgrænse (eller over 8 s): ' + JSON.stringify(Gem._TIDSGRAENSE));
  });

  await t('C2: hænger indexedDB.open, afgøres alle() og gem() (afvist med forklaring), og næste kald prøver igen', async () => {
    const idb = lavFalskIdb();
    idb.hæng = true;
    const Gem = friskGem(idb);
    if (Gem._TIDSGRAENSE) Gem._TIDSGRAENSE.aabnMs = 100;
    const a = await inden(Gem.alle(), 1500);
    assert.match(a, /^afvist: .*ikke svarer/, 'alle(): ' + a);
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1)), 1500);
    assert.match(g, /^afvist/, 'gem(): ' + g);
    assert.strictEqual(idb.aabninger, 2, 'det andet kald prøvede ikke at åbne igen');
    // Svarer databasen igen, virker alt.
    idb.hæng = false;
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 2);
    assert.strictEqual(await inden(Gem.gem(r), 1500), 'ok');
    assert.ok(idb.data.has(r.id));
  });

  await t('C2: tabt forbindelse (transaction kaster UnknownError): gem nr. 2 lykkes med en ny forbindelse', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.tabForbindelse();
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 2);
    assert.strictEqual(await inden(Gem.gem(r), 1500), 'ok');
    assert.ok(idb.data.has(r.id), 'gem nr. 2 nåede ikke databasen');
    assert.strictEqual(idb.aabninger, 2);
    assert.strictEqual((await Gem.alle()).length, 2);
  });

  await t('C2: lukker browseren forbindelsen (onclose), åbner næste gem en ny', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.lukForbindelse();
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 2);
    assert.strictEqual(await inden(Gem.gem(r), 1500), 'ok');
    assert.ok(idb.data.has(r.id));
  });

  await t('C2: vil en anden fane opgradere (versionchange), lukkes og glemmes forbindelsen', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.versionsskift();
    assert.strictEqual(idb.forbindelser[0].lukket, true, 'forbindelsen blev ikke lukket');
    assert.strictEqual(await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 2)), 1500), 'ok');
    assert.strictEqual(idb.aabninger, 2);
  });

  await t('C2: dør også den nye forbindelse, afvises gemmet (kun ét nyt forsøg)', async () => {
    const idb = lavFalskIdb();
    idb.altidTabt = true;
    const Gem = friskGem(idb);
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1)), 1500);
    assert.match(g, /^afvist/);
    assert.strictEqual(idb.aabninger, 2);
  });

  // Tabes forbindelsen, MENS gemmet er i gang, får anmodningen AbortError, og bagefter får transaktionen den rigtige
  // fejl (spec: «abort a transaction»). Det er transaktionens fejl, der afgør, om der prøves igen (L2).
  await t('L2: tabes forbindelsen midt i et gem (anmodningen får AbortError), prøves gemmet igen med en ny forbindelse', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.forbindelser[0].transaction = () => {
      const tx = { error: null };
      tx.objectStore = () => ({ put: () => {
        const req = { error: null };
        setTimeout(() => {
          req.error = domFejl('AbortError', 'The transaction was aborted, so the request cannot be fulfilled.');
          if (req.onerror) req.onerror();
          tx.error = domFejl('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again');
          if (tx.onabort) tx.onabort();
        }, 0);
        return req;
      } });
      return tx;
    };
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 2);
    assert.strictEqual(await inden(Gem.gem(r), 1500), 'ok');
    assert.ok(idb.data.has(r.id), 'tegningen nåede ikke databasen');
    assert.strictEqual(idb.aabninger, 2, 'der blev ikke åbnet en ny forbindelse');
  });

  // Specifikationens tvungne lukning («close a database connection» med forced flag): anmodningen får AbortError,
  // transaktionen får OGSÅ AbortError, og bagefter kommer db.onclose — hver som sin egen opgave (cr-3).
  await t('L2: tvungen lukning efter specifikationen (transaktionens fejl er også AbortError): gemmet prøves igen', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    const db0 = idb.forbindelser[0];
    db0.transaction = () => {
      const tx = { error: null };
      tx.objectStore = () => ({ put: () => {
        const req = { error: null };
        setTimeout(() => {
          req.error = domFejl('AbortError', 'The transaction was aborted, so the request cannot be fulfilled.');
          if (req.onerror) req.onerror();
          setTimeout(() => {
            tx.error = domFejl('AbortError', 'The connection was closed.');
            if (tx.onabort) tx.onabort();
            setTimeout(() => { db0.lukket = true; if (db0.onclose) db0.onclose(); }, 0);
          }, 0);
        }, 0);
        return req;
      } });
      return tx;
    };
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 2);
    assert.strictEqual(await inden(Gem.gem(r), 1500), 'ok');
    assert.ok(idb.data.has(r.id), 'tegningen nåede ikke databasen');
    assert.strictEqual(idb.aabninger, 2, 'der blev ikke åbnet en ny forbindelse');
  });

  await t('C2: andre fejl (fx fuldt lager) prøves ikke igen', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.aabn();
    idb.forbindelser[0].transaction = () => { throw domFejl('QuotaExceededError', 'Fuldt'); };
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1)), 1500);
    assert.match(g, /^afvist: Fuldt/);
    assert.strictEqual(idb.aabninger, 1);
  });

  // H1-valget: kun det allerførste forsøg i sessionen må falde tilbage til hukommelsen — også når det forsøg hang og
  // aldrig åbnede databasen. Ellers kunne et nyt gem stille ende i hukommelsen, mens tegningerne ligger i IndexedDB (F1).
  await t('H1: hang det første open, og fejler det næste, afvises gem() (aldrig hukommelsen)', async () => {
    const idb = lavFalskIdb();
    idb.hæng = true;
    const Gem = friskGem(idb);
    Gem._TIDSGRAENSE.aabnMs = 100;
    const a = await inden(Gem.alle(), 1500);
    assert.match(a, /^afvist: .*ikke svarer/, 'alle(): ' + a);
    idb.hæng = false;
    idb.aabnFejler = true;
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1)), 1500);
    assert.match(g, /^afvist: .*Luk appen helt/, 'gem(): ' + g);
    assert.strictEqual(Gem.status.kunHukommelse, false, 'faldt tilbage til hukommelsen');
  });

  await t('H1: er IndexedDB åbnet én gang, og fejler genåbningen efter onclose, afvises gem() og alle() (aldrig hukommelsen)', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    const r1 = Gem.nyTegning('t-rex', 'farvelaeg', 1);
    await Gem.gem(r1);
    idb.lukForbindelse();
    idb.aabnFejler = true;
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 2)), 1500);
    assert.match(g, /^afvist: .*Luk appen helt/, 'gem(): ' + g);
    const a = await inden(Gem.alle(), 1500);
    assert.match(a, /^afvist/, 'alle(): ' + a);
    assert.strictEqual(Gem.status.kunHukommelse, false, 'faldt tilbage til hukommelsen');
    // Kan lageret åbnes igen, er den gemte tegning der stadig, og intet er endt i hukommelsen.
    idb.aabnFejler = false;
    assert.deepStrictEqual((await Gem.alle()).map((x) => x.id), [r1.id]);
  });

  await t('H1: tabt forbindelse, og open kaster ved det nye forsøg: gem() afvises (aldrig hukommelsen)', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.tabForbindelse();
    const aabn = idb.open;
    idb.open = () => { throw domFejl('UnknownError', 'Internal error'); };
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 2)), 1500);
    assert.match(g, /^afvist: .*Luk appen helt/, 'gem(): ' + g);
    assert.strictEqual(Gem.status.kunHukommelse, false, 'faldt tilbage til hukommelsen');
    // Den afviste åbning huskes ikke: næste kald prøver igen.
    idb.open = aabn;
    assert.strictEqual(await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 3)), 1500), 'ok');
    assert.strictEqual(idb.data.size, 2);
  });

  await t('UI4: fejlteksterne har kun fejlens navn i parentes, ikke browserens engelske tekst', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    idb.lukForbindelse();
    idb.aabnFejler = true;
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 2)), 1500);
    assert.match(g, /Luk appen helt, og åbn den igen\. \(UnknownError\)$/, 'genåbn fejler: ' + g);
    // Ved det første forsøg (hukommelsen): status.fejl er kun navnet; en fejl uden navn hedder «ukendt fejl».
    const Gem2 = friskGem({ open() { throw domFejl('SecurityError', 'The operation is insecure.'); } });
    await Gem2.aabn();
    assert.strictEqual(Gem2.status.fejl, 'SecurityError');
    const Gem3 = friskGem({ open() { throw 'noget gik galt'; } });   // en fejl uden navn
    await Gem3.aabn();
    assert.strictEqual(Gem3.status.fejl, 'ukendt fejl');
  });

  await t('M1: hænger en transaktion, afvises gem() efter tidsgrænsen (højst 10 s), og næste kald åbner en ny forbindelse', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    const ms = Gem._TIDSGRAENSE.transaktionMs;
    assert.ok(ms > 0 && ms <= 10000, 'ingen tidsgrænse for en transaktion (eller over 10 s): ' + ms);
    await Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 1));
    Gem._TIDSGRAENSE.transaktionMs = 100;
    idb.txHæng = true;
    const g = await inden(Gem.gem(Gem.nyTegning('t-rex', 'farvelaeg', 2)), 1500);
    assert.match(g, /^afvist: .*svarer ikke/, 'gem(): ' + g);
    idb.txHæng = false;
    // Den hængende transaktion holder stadig lageret (i IndexedDB også på tværs af forbindelser): næste gem åbner en
    // ny forbindelse, men venter på den og giver også op efter tidsgrænsen (A2).
    const r3 = Gem.nyTegning('t-rex', 'farvelaeg', 3);
    const g3 = await inden(Gem.gem(r3), 1500);
    assert.match(g3, /^afvist: .*svarer ikke/, 'gem() bag den hængende transaktion: ' + g3);
    assert.strictEqual(idb.aabninger, 2, 'den hængende forbindelse blev ikke glemt');
    // Bliver den hængende transaktion færdig, virker lageret igen.
    idb.slipTx();
    const r4 = Gem.nyTegning('t-rex', 'farvelaeg', 4);
    assert.strictEqual(await inden(Gem.gem(r4), 1500), 'ok');
    assert.ok(idb.data.has(r4.id), 'næste gem nåede ikke databasen');
  });

  await t('A2: et ældre gem, der hang, lander før et nyere gem af samme tegning (skrivninger kører én ad gangen)', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    Gem._TIDSGRAENSE.transaktionMs = 100;
    const rec = Gem.nyTegning('t-rex', 'farvelaeg', 1);
    await Gem.gem(rec);
    idb.txHæng = true;
    const gammel = Object.assign({}, rec, { felter: { f1: '#e03131' }, aendret: 2 });
    assert.match(await inden(Gem.gem(gammel), 1500), /^afvist: .*svarer ikke/);
    idb.txHæng = false;
    const ny = Object.assign({}, rec, { felter: { f1: '#1971c2' }, aendret: 3 });
    const gemNy = inden(Gem.gem(ny), 1500);
    await new Promise((ok) => setTimeout(ok, 30));      // under tidsgrænsen på 100 ms
    assert.strictEqual(idb.data.get(rec.id).felter.f1, undefined, 'det nyere gem ventede ikke på det ældre');
    idb.slipTx();
    assert.strictEqual(await gemNy, 'ok');
    assert.strictEqual(idb.data.get(rec.id).felter.f1, '#1971c2', 'det ældre gem overskrev det nyere');
    assert.strictEqual(idb.data.get(rec.id).aendret, 3);
  });

  // Appen har ingen egen vagt mod en forældet læsning efter et gem, der gav op: den hviler på IndexedDB's rækkefølge,
  // hvor en læsning venter på de skrivninger, der er oprettet før den, også på tværs af forbindelser (cr-4, sec-F4).
  await t('A2: en læsning efter et gem, der hang og gav op, venter på det og ser aldrig den ældre udgave', async () => {
    const idb = lavFalskIdb();
    const Gem = friskGem(idb);
    Gem._TIDSGRAENSE.transaktionMs = 400;    // margen: Windows' timer kan runde hver setTimeout op til ca. 16 ms
    const rec = Gem.nyTegning('t-rex', 'farvelaeg', 1);
    await Gem.gem(rec);
    idb.txHæng = true;
    const ny = Object.assign({}, rec, { felter: { f1: '#e03131' }, aendret: 2 });
    assert.match(await inden(Gem.gem(ny), 1500), /^afvist: .*svarer ikke/);   // gemmet giver op …
    idb.txHæng = false;                                // … men skrivningen holdes stadig
    const laes = Gem.alle();
    await new Promise((ok) => setTimeout(ok, 50));     // et godt stykke under tidsgrænsen
    idb.slipTx();                                      // den hængende skrivning lander
    const alle = await laes;
    assert.strictEqual(alle.length, 1);
    assert.strictEqual(alle[0].felter.f1, '#e03131', 'læsningen så den ældre udgave forbi den hængende skrivning');
  });

  delete global.indexedDB;
  console.log((process.exitCode ? '✗' : '✓') + ' test-gem-idb: ' + ok + ' ok');
})();
