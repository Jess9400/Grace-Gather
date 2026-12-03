import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const catalog = JSON.parse(readFileSync(root + 'mobile/src/generated/catalog.json', 'utf8'));
const source = JSON.parse(readFileSync(root + 'dist/scripture.json', 'utf8'));
const backend = JSON.parse(readFileSync(root + 'supabase/functions/_shared/journey-catalog.json', 'utf8'));
const { PSALM23 } = await import(root + 'dist/psalms.js');

const editions = { figueiredo: 'pt', torresamat: 'es' };

test('Portuguese and Spanish Catholic readers have their own Catholic edition', () => {
  for (const [id, language] of Object.entries(editions)) {
    const matches = catalog.editions.filter(
      (e) => e.language === language && e.traditions.includes('catholic'),
    );
    assert.deepEqual(matches.map((e) => e.id), [id]);
    // Catholic first; never offered as a Protestant text. Orthodox readers get
    // it only as a named stand-in, because no Orthodox Bible exists in this language.
    assert.deepEqual(matches[0].traditions, ['catholic', 'orthodox']);
    assert.ok(matches[0].standIn.orthodox);
  }
});

test('the new editions carry the same six themes as the English Catholic edition, with sources', () => {
  const dra = catalog.editions.find((e) => e.id === 'dra');
  for (const id of Object.keys(editions)) {
    const edition = catalog.editions.find((e) => e.id === id);
    assert.equal(edition.license, 'Public domain');
    assert.ok(edition.attribution.length > 80 && edition.licenseUrl && edition.sourceUrl);
    assert.deepEqual(edition.passages.map((p) => p.theme), dra.passages.map((p) => p.theme));
    for (const [i, passage] of edition.passages.entries()) {
      assert.match(passage.id, new RegExp('^' + id + '-'));
      assert.match(passage.sourceUrl, /^https:\/\/archive\.org\/details\/.+\/page\/n\d+\/mode\/1up$/);
      assert.ok(passage.text.length > 20, passage.id);
      assert.deepEqual(passage.context, dra.passages[i].context);
      assert.deepEqual(passage.situations, dra.passages[i].situations);
    }
    assert.equal(PSALM23[id].verses.length, 6);
    assert.deepEqual(catalog.PSALM23[id], PSALM23[id]);
  }
});

test('app and backend catalogs match the authored scripture source', () => {
  assert.deepEqual(catalog.editions, source.editions);
  assert.deepEqual(backend.editions, source.editions);
});

test('original spelling is kept, not modernised', () => {
  const text = (id) => catalog.editions.find((e) => e.id === id).passages.map((p) => p.text).join(' ');
  assert.match(text('figueiredo'), /alliviarei/);
  assert.match(text('figueiredo'), /\bDeos\b/);
  assert.match(text('torresamat'), /Venid á mí/);
  assert.match(text('torresamat'), /corazon/);
});

// The verse paths, read from the app's source (a plain list of references).
const versePaths = Function(
  'return ' + readFileSync(root + 'mobile/src/lib/journal-verse-path.ts', 'utf8').match(/versePaths[^=]*=\s*(\{[\s\S]*?\n\});/)[1].replace(/\/\/.*$/gm, ''),
)();

test('every journal theme has its verse in each Catholic passage edition, from the scans', () => {
  const map = JSON.parse(readFileSync(root + 'mobile/src/generated/journal-map.json', 'utf8'));
  // Hebrew-based Psalm and Matthew 5 numbers, as each Vulgate edition prints them.
  const vulgate = { 'PSA.23.2': '22:2', 'PSA.46.10': '45:11', 'PSA.51.10': '50:12', 'PSA.55.22': '54:23', 'PSA.56.8': '55:9', 'PSA.61.2': '60:3', 'PSA.73.23': '72:24', 'PSA.103.12': '102:12', 'PSA.126.5': '125:5', 'PSA.6.2': '6:3', 'PSA.25.16': '24:16', 'PSA.40.1': '39:2', 'PSA.56.3': '55:4', 'PSA.73.26': '72:26', 'PSA.94.19': '93:19', 'PSA.139.10': '138:10', 'PSA.23.4': '22:4', 'PSA.42.11': '41:12', 'PSA.13.1': '12:1', 'PSA.34.18': '33:19', 'PSA.147.3': '146:3', 'PSA.116.1': '114:1', 'PSA.139.23': '138:23', 'PSA.62.8': '61:9', 'MAT.5.4': '5:5' };
  for (const id of Object.keys(editions)) {
    const edition = catalog.editions.find((e) => e.id === id);
    const verses = [...edition.passages, ...edition.journalVerses];
    // Each theme's verse and every step on a verse path (e.g. grief).
    const references = [...new Set([...map.map((t) => t.verse), ...Object.values(versePaths).flat()])];
    for (const reference of references) {
      const verse = verses.find((v) => v.verse === reference);
      if (!verse) {
        assert.ok(new Set(['EPH.2.19', 'GAL.6.2', 'GAL.6.10', '1PE.4.10', 'ROM.12.15', 'ROM.12.18', 'EPH.4.26', 'EPH.4.29', 'HEB.4.16', 'HEB.13.5', 'ROM.8.1', 'COL.3.15']).has(reference), `${id} lost an existing verified passage: ${reference}`);
        continue;
      }
      if (vulgate[reference]) assert.ok(verse.reference.includes(vulgate[reference]), verse.reference);
    }
    // Existing theme bases are never lost, and every path still has at least
    // five verified verses for this limited edition. No invented translations.
    for (const theme of map) assert.ok(verses.some(v => v.verse === theme.verse), `${id} ${theme.id}`);
    for (const [theme, path] of Object.entries(versePaths))
      assert.ok(path.filter(ref => verses.some(v => v.verse === ref)).length >= 5, `${id} ${theme} has too few available choices`);
    for (const verse of edition.journalVerses) {
      assert.match(verse.id, new RegExp('^' + id + '-[a-z0-9-]+-\\d+-\\d+$'));
      assert.match(verse.sourceUrl, /^https:\/\/archive\.org\/details\/.+\/page\/n\d+\/mode\/1up$/);
      // John 11:35 is three words in Figueiredo ("Então chorou Jesus.").
      assert.ok(verse.text.length > 15 && !/\d/.test(verse.text), verse.id);
    }
    const ids = verses.map((v) => v.id);
    assert.equal(new Set(ids).size, ids.length);
  }
  const text = (id) => catalog.editions.find((e) => e.id === id).journalVerses.map((v) => v.text).join(' ');
  assert.match(text('figueiredo'), /peccados/);
  assert.match(text('figueiredo'), /\bhum\b/);
  assert.match(text('torresamat'), /oracion/);
  assert.match(text('torresamat'), /Christo/);
});

test('the Study tab names a stand-in Bible once, until the reader closes the note', async () => {
  const { readFile } = await import('node:fs/promises');
  const pro = await readFile(new URL('../src/app/pro.tsx', import.meta.url), 'utf8');
  assert.match(pro, /standInNote\(edition, profile\.tradition\)/);
  assert.match(pro, /stand-in-seen:\$\{profile\.edition\}:\$\{profile\.tradition\}/);
  assert.match(pro, /storage\.setItem\(standInKey, "1"\)/);
});
