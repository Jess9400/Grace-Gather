import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(import.meta.url);
const ts = require('../node_modules/typescript');
const source = readFileSync(root + 'src/lib/help-lines.ts', 'utf8');
const module = { exports: {} };
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, { module, exports: module.exports });
const { withRegion, helplineNumbers, helplineText, helplineUrl } = module.exports;

test('people in the United States and Canada can call or text 988 with one tap', () => {
  for (const country of ['US', 'CA']) {
    const place = { language: 'en', country };
    assert.deepEqual({ ...helplineNumbers(place) }, { call: '988', text: '988' });
    assert.match(helplineText(place), /988/);
  }
  assert.equal(helplineUrl({ language: 'en', country: 'US' }), 'https://988lifeline.org');
  assert.equal(helplineUrl({ language: 'en', country: 'CA' }), 'https://988.ca');
  for (const language of ['pt', 'es', 'ru']) assert.match(helplineText({ language, country: 'US' }), /988/);
});

test('the phone region fills in only when the profile has no country', () => {
  assert.equal(withRegion({ language: 'en', country: '' }, 'us').country, 'US');
  assert.equal(withRegion({ language: 'pt', country: 'BR' }, 'US').country, 'BR');
  assert.equal(withRegion({ language: 'en', country: '' }, null).country, '');
});

test('Brazil keeps CVV 188 and everywhere else keeps the worldwide list', () => {
  const brazil = { language: 'pt', country: 'BR' };
  assert.deepEqual({ ...helplineNumbers(brazil) }, { call: '188' });
  assert.match(helplineText(brazil), /188/);
  assert.equal(helplineUrl(brazil), 'https://cvv.org.br');
  for (const country of ['', 'PT', 'GB', 'RU']) {
    const place = { language: 'en', country };
    assert.equal(helplineNumbers(place), null);
    assert.equal(helplineUrl(place), 'https://findahelpline.com');
    assert.doesNotMatch(helplineText(place), /988/);
  }
});
