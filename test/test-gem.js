// Tester gem.js: dataformat, migrering, rensning af streger, indstillinger, gaver og lageret (hukommelses-udgaven).
'use strict';
const assert = require('assert');
const Gem = require('../gem.js');

let ok = 0;
async function t(navn, fn) {
  try { await fn(); ok++; } catch (e) { console.error('✗ ' + navn + '\n  ' + (e && e.stack || e)); process.exitCode = 1; }
}

(async () => {
  await t('nyTegning har alle felter', () => {
    const r = Gem.nyTegning('t-rex', 'farvelaeg', 1000);
    assert.strictEqual(r.format, Gem.FORMAT);
    assert.strictEqual(r.motiv, 't-rex');
    assert.deepStrictEqual(r.felter, {});
    assert.deepStrictEqual(r.streger, []);
    assert.strictEqual(r.faerdig, false);
    assert.throws(() => Gem.nyTegning('', 'farvelaeg'));
    assert.throws(() => Gem.nyTegning('x', 'ukendt'));
  });

  await t('rensStreg afviser dårlige streger', () => {
    const god = { vaerktoej: 'pensel', farve: '#ff0000', bredde: 12, pkt: [1, 2, 0.5, 3, 4, 0.5] };
    assert.deepStrictEqual(Gem.rensStreg(god), god);
    assert.ok(Gem.rensStreg(Object.assign({}, god, { farve: 'regnbue' })));
    assert.strictEqual(Gem.rensStreg(Object.assign({}, god, { farve: 'red' })), null);
    assert.strictEqual(Gem.rensStreg(Object.assign({}, god, { vaerktoej: 'kniv' })), null);
    assert.strictEqual(Gem.rensStreg(Object.assign({}, god, { pkt: [1, 2] })), null);
    assert.strictEqual(Gem.rensStreg(Object.assign({}, god, { pkt: [1, 2, NaN] })), null);
    assert.strictEqual(Gem.rensStreg(Object.assign({}, god, { bredde: 0 })), null);
  });

  await t('migrerTegning reparerer og bevarer', () => {
    const r = Gem.migrerTegning({ id: 'a', slags: 'farvelaeg', motiv: 'kat', felter: { hoved: '#00ff00', ond: 'url(x)' },
      streger: [{ vaerktoej: 'pensel', farve: '#000000', bredde: 5, pkt: [0, 0, 1] }, { skrald: 1 }], faerdig: 'ja' });
    assert.deepStrictEqual(r.felter, { hoved: '#00ff00' });
    assert.strictEqual(r.streger.length, 1);
    assert.strictEqual(r.faerdig, false);
    assert.strictEqual(r.format, Gem.FORMAT);
    assert.strictEqual(Gem.migrerTegning(null), null);
    assert.strictEqual(Gem.migrerTegning({ id: 'b', slags: 'x', motiv: 'kat' }), null);
    assert.deepStrictEqual(Gem.migrerTegning({ id: 'c', format: Gem.FORMAT + 1 }), { fremtid: true, id: 'c' });
  });

  await t('migreringskæden bruges (format 0 → 1 via en prøve-migrering)', () => {
    Gem._MIGRERINGER[0] = (rec) => Object.assign({}, rec, { motiv: rec.gammeltNavn });
    try {
      const r = Gem.migrerTegning({ id: 'd', format: 0, slags: 'trin', gammeltNavn: 'kat' });
      assert.strictEqual(r.motiv, 'kat');
      assert.strictEqual(r.format, 1);
    } finally { delete Gem._MIGRERINGER[0]; }
    assert.strictEqual(Gem.migrerTegning({ id: 'e', format: -1, slags: 'trin', motiv: 'kat' }), null);
  });

  await t('indstillinger: standard, ukendte værdier ignoreres, ødelagt JSON', () => {
    assert.deepStrictEqual(Gem.laesIndstillinger(null), Gem.STANDARD_INDST);
    assert.deepStrictEqual(Gem.laesIndstillinger('{ødelagt'), Gem.STANDARD_INDST);
    const r = Gem.laesIndstillinger(JSON.stringify({ tema: 'dino', visAlle: true, kunPenTegner: false, ondt: '<x>' }));
    assert.deepStrictEqual(r, { format: 1, tema: 'dino', visAlle: true, kunPenTegner: false });
    assert.strictEqual(Gem.laesIndstillinger(JSON.stringify({ tema: 'pirat' })).tema, null);
  });

  await t('gaver: niveau 3 pakkes ud for hver 3. færdige, eget tema først', () => {
    const m = [
      { id: 'a', tema: 'dino', niveau: 1 }, { id: 'b', tema: 'dino', niveau: 3 },
      { id: 'c', tema: 'enhjorning', niveau: 3 }, { id: 'd', tema: 'enhjorning', niveau: 2 },
    ];
    let s = Gem.synligeMotiver(m, 0, 'enhjorning', false);
    assert.deepStrictEqual(s.synlige.map((x) => x.id), ['a', 'd']);
    assert.deepStrictEqual(s.gaver.map((x) => x.id), ['c', 'b']);
    assert.strictEqual(s.tilNaesteGave, 3);
    s = Gem.synligeMotiver(m, 4, 'enhjorning', false);
    assert.deepStrictEqual(s.synlige.map((x) => x.id), ['a', 'c', 'd']);
    assert.strictEqual(s.tilNaesteGave, 2);
    s = Gem.synligeMotiver(m, 99, 'dino', false);
    assert.strictEqual(s.synlige.length, 4);
    assert.strictEqual(s.tilNaesteGave, null);
    s = Gem.synligeMotiver(m, 0, null, true);
    assert.strictEqual(s.synlige.length, 4);
  });

  await t('lager uden IndexedDB: gem, hent, alle, kladde, slet', async () => {
    const a = Gem.nyTegning('kat', 'farvelaeg', 1);
    const b = Gem.nyTegning('kat', 'farvelaeg', 2);
    b.aendret = 5;
    await Gem.gem(a);
    await Gem.gem(b);
    assert.strictEqual(Gem.status.kunHukommelse, true);
    assert.strictEqual((await Gem.hent(a.id)).motiv, 'kat');
    const liste = await Gem.alle();
    assert.deepStrictEqual(liste.map((x) => x.id), [b.id, a.id]);
    assert.strictEqual((await Gem.kladde('kat', 'farvelaeg')).id, b.id);
    b.faerdig = true;
    await Gem.gem(b);
    assert.strictEqual((await Gem.kladde('kat', 'farvelaeg')).id, a.id);
    await Gem.slet(a.id);
    assert.strictEqual(await Gem.hent(a.id), null);
    await assert.rejects(() => Gem.gem({ id: 'x' }));
  });

  await t('gem kopierer (senere ændringer i hukommelsen rører ikke det gemte)', async () => {
    const a = Gem.nyTegning('fisk', 'farvelaeg', 1);
    await Gem.gem(a);
    a.felter.krop = '#123456';
    assert.deepStrictEqual((await Gem.hent(a.id)).felter, {});
  });

  console.log((process.exitCode ? '✗' : '✓') + ' test-gem: ' + ok + ' ok');
})();
