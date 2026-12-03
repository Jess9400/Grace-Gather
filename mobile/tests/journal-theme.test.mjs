import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(import.meta.url);
const ts = require('../node_modules/typescript');
const cache = new Map();
function load(path) {
  if (!extname(path)) path += existsSync(path + '.ts') ? '.ts' : existsSync(path + '.js') ? '.js' : '.json';
  if (cache.has(path)) return cache.get(path).exports;
  const module = { exports: {} };
  cache.set(path, module);
  const source = readFileSync(path, 'utf8');
  if (path.endsWith('.json')) module.exports = JSON.parse(source);
  else runInNewContext(ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText, { module, exports: module.exports, require: name => name.startsWith('.') ? load(resolve(dirname(path), name)) : require(name) }, { filename: path });
  return module.exports;
}
const { journalAction, journalTheme, says } = load(resolve(root, 'mobile/src/lib/journal-guidance.ts'));
const { refreshPortuguesePrayerCopy } = load(resolve(root, 'mobile/src/lib/journal-prayer-copy.ts'));

test('older saved prayer wording is updated for display without changing other responses', () => {
  const old = { actionId: 'A03', actionTitle: 'Orar sobre o peso de hoje', actionPrompt: 'Reserve um minuto para contar a Deus o peso que sente. Pode escrever algumas palavras ou ficar em oração silenciosa.' };
  const updated = refreshPortuguesePrayerCopy(old, 'pt');
  assert.equal(updated.actionTitle, 'Conversar com Deus sobre hoje');
  assert.equal(updated.actionPrompt, 'Conte a Deus como você está hoje. Pode escrever algumas palavras ou orar em silêncio.');
  assert.equal(old.actionTitle, 'Orar sobre o peso de hoje');
  assert.equal(refreshPortuguesePrayerCopy(old, 'en'), old);
  assert.equal(refreshPortuguesePrayerCopy({...old, actionId: 'A04'}, 'pt').actionTitle, old.actionTitle);
});
// The backup reader, used when the AI is off or unavailable; the entry's
// own feeling (mood) only decides when no words match.
const theme = (text, mood = 'unsure') => journalTheme({ text, mood }).id;

test('keywords match whole words, not pieces of other words', () => {
  assert.equal(theme('I miss my parents so much', 'sad'), 'sadness');
  assert.equal(theme('I studied all night for my exam', 'anxious'), 'anxiety');
  assert.equal(theme('Today felt different, lighter', 'peaceful'), 'peace');
  assert.equal(theme('My current job is fine but I feel empty', 'sad'), 'sadness');
  assert.equal(theme("I'm worried my son is in danger at school", 'anxious'), 'anxiety');
  assert.equal(theme('The hospitality at church today was lovely', 'peaceful'), 'peace');
  assert.equal(theme('Desculpa, hoje estou só cansada', 'unsure'), 'unclear');
});

test('the words still find their themes', () => {
  assert.equal(theme("I can't pay the rent this month"), 'money');
  assert.equal(theme('My father died last night'), 'grief');
  assert.equal(theme('Mom is in the hospital again'), 'illness');
  assert.equal(theme("I'm so angry at my brother"), 'anger');
  assert.equal(theme('I regret what I said to her'), 'guilt');
  assert.equal(theme('Perdi o emprego e não tenho dinheiro'), 'money');
  assert.equal(theme('Mi abuela murió ayer'), 'grief');
  assert.equal(theme('Мама в больнице'), 'illness');
  assert.equal(theme('Я злюсь на себя'), 'anger');
  assert.equal(theme('Estou esgotada'), 'exhaustion');
  assert.equal(theme('Thank you for this beautiful day'), 'gratitude');
});

test('"not" cancels a feeling, but not a need', () => {
  assert.equal(theme("I'm not angry anymore, just tired of waiting", 'peaceful'), 'peace');
  assert.equal(theme("I don't feel guilty, I feel sad", 'sad'), 'sadness');
  assert.equal(theme('Я не виноват, но мне грустно', 'sad'), 'sadness');
  assert.equal(theme('No estoy enojado, estoy triste', 'sad'), 'sadness');
  assert.equal(theme('Não estou com raiva, só triste', 'sad'), 'sadness');
  // Still the feeling when "never" or "can't" only make it stronger.
  assert.equal(theme("I've never been so angry"), 'anger');
  assert.equal(theme("I can't stop being angry"), 'anger');
  // Lacking money is still money.
  assert.equal(theme('I have no money for food'), 'money');
  assert.equal(theme('У меня нет денег'), 'money');
});

test('says() matches from the start of a word', () => {
  assert.equal(says('parents', 'rent\\b'), false);
  assert.equal(says('the rent is due', 'rent\\b'), true);
  assert.equal(says('hospitality', 'hospital(?!it)'), false);
  assert.equal(says('hospitalized', 'hospital(?!it)'), true);
  assert.equal(says('я не виноват', 'винов', true), false);
  assert.equal(says('я виновата', 'винов', true), true);
});

test('grief walks a path of verses, one per entry', () => {
  const { journalVerseFor: pick, versePaths } = load(resolve(root, 'mobile/src/lib/journal-verse-path.ts'));
  const journalVerseFor = (entry, journal) => {
    const theme = journalTheme(entry);
    return pick(entry, journal, theme, (e) => journalTheme(e).id);
  };
  const grief = (n, extra = {}) => ({ id: 'g' + n, text: 'My mother died and I miss her', mood: 'sad', themeId: 'grief', createdAt: `2026-11-${String(n).padStart(2, '0')}T10:00:00Z`, ...extra });
  const journal = Array.from({ length: versePaths.grief.length + 2 }, (_, i) => grief(i + 1));
  // Each new grief entry gets the next verse; after every available verse the path starts again.
  assert.deepEqual(journal.map((e) => journalVerseFor(e, journal)), [...versePaths.grief, ...versePaths.grief.slice(0, 2)]);
  // Other themes in between do not move the path; deleted entries do not count.
  const mixed = [grief(1), { ...grief(2), themeId: 'joy', text: 'A happy day' }, grief(3, { deletedAt: '2026-11-04T00:00:00Z' }), grief(4)];
  assert.equal(journalVerseFor(mixed[3], mixed), 'JHN.11.35');
  // A theme without a path keeps its one verse.
  assert.equal(journalVerseFor({ id: 'j', text: 'joy', mood: 'grateful', themeId: 'joy', createdAt: '2026-11-09T00:00:00Z' }, journal), 'JAS.5.13');
});

test('repeated writing suggestions vary across recent entries and preserve safety actions', () => {
  const entry = { id: 'today', createdAt: '2026-11-23', text: 'I feel hopeless', themeId: 'hopelessness', suggestedAction: 'A08', mood: 'unsure' };
  const profile = { tradition: 'protestant' };
  const yesterday = { ...entry, id: 'yesterday', createdAt: '2026-11-22', response: { actionId: 'A08' } };
  const older = { ...yesterday, id: 'older', createdAt: '2026-11-21', response: { actionId: 'A19' } };
  assert.equal(journalAction(entry, profile), 'A08');
  assert.equal(journalAction(entry, profile, [yesterday]), 'A19');
  assert.equal(journalAction(entry, profile, [older, yesterday]), 'A09');
  assert.equal(journalAction(entry, profile, [{ ...yesterday, deletedAt: '2026-11-23' }]), 'A08');
  assert.equal(journalAction({ ...entry, safety: true }, profile, [yesterday]), 'A08');
});
