import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { generateJournalChat } from '../../supabase/functions/_shared/journal-chat-generation.js';
import { AI_CONSENT_VERSION } from '../../supabase/functions/_shared/journey-policy.js';
import { journalChatInput } from '../../supabase/functions/_shared/journal-chat-policy.js';
const root = fileURLToPath(new URL('../', import.meta.url));
const ts = createRequire(import.meta.url)('typescript');
const cache = new Map();
function load(path) {
  if (!extname(path)) path += existsSync(path + '.ts') ? '.ts' : existsSync(path + '.js') ? '.js' : '.json';
  if (cache.has(path)) return cache.get(path).exports;
  const module = { exports: {} }; cache.set(path, module);
  const source = readFileSync(path, 'utf8');
  if (path.endsWith('.json')) module.exports = JSON.parse(source);
  else runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText,
    { module, exports: module.exports, require: name => load(resolve(dirname(path), name)) });
  return module.exports;
}
const input = journalChatInput({ consentVersion: AI_CONSENT_VERSION, text: 'I hope for a better week', preferences: { language: 'en', scriptureLanguage: 'en', tradition: 'protestant', edition: 'web', candlePractice: true }, messages: [{ role: 'user', content: 'I want to keep reflecting' }], previousActions: [] });
const catalog = JSON.parse(readFileSync(new URL('../../supabase/functions/_shared/journey-catalog.json', import.meta.url)));
test('missing support field gets one fresh validated attempt, never an assumed false', async () => {
  const attempts = [];
  const result = await generateJournalChat(async n => { attempts.push(n); return JSON.stringify(n ? { support: false, reply: 'Take a quiet moment for prayer.', actionId: null } : { reply: 'First invalid response.' }); }, input, catalog);
  assert.deepEqual(attempts, [0, 1]);
  assert.equal(result.reply, 'Take a quiet moment for prayer.');
  await assert.rejects(generateJournalChat(async () => '{"reply":"still missing safety"}', input, catalog), /invalid_model_response/);
});
test('repaired danger flag stays support-only; network errors do not multiply requests', async () => {
  const result = await generateJournalChat(async n => n ? '{"support":true}' : 'not json', input, catalog);
  assert.equal(result.support, true); assert.equal(result.reply, ''); assert.equal(result.actionId, null);
  let calls = 0;
  await assert.rejects(generateJournalChat(async () => { calls++; throw Error('provider_busy'); }, input, catalog), /provider_busy/);
  assert.equal(calls, 1);
});
test('three new hope, gratitude and peace entries get distinct relevant verses and actions', () => {
  const { journalVerseFor } = load(resolve(root, 'src/lib/journal-verse-path.ts'));
  const { journalTheme, journalAction } = load(resolve(root, 'src/lib/journal-guidance.ts'));
  for (const themeId of ['hope','gratitude','peace']) {
    const entries = [], verses = [], actions = [];
    const profile = { language: 'en', tradition: 'protestant', edition: 'web' };
    for (let i = 1; i <= 3; i++) {
      const entry = { id: `${themeId}-${i}`, themeId, text: 'A fresh moment to reflect.', mood: 'hopeful', createdAt: `2026-12-03T10:0${i}:00Z` };
      verses.push(journalVerseFor(entry, entries, journalTheme(entry), e => journalTheme(e).id));
      const actionId = journalAction(entry, profile, entries); actions.push(actionId);
      entries.push({ ...entry, response: { actionId } });
    }
    assert.equal(new Set(verses).size, 3, themeId);
    assert.equal(new Set(actions).size, 3, themeId);
  }
});
test('reset countdown identifies a journal pause and handles local midnight as an instant', () => {
  const { journalResetDelay } = load(resolve(root, 'src/lib/journal-allowance.ts'));
  const now = Date.parse('2026-12-03T23:00:00-03:00');
  assert.equal(journalResetDelay('2026-12-04T03:00:00Z', now), '01:00');
  assert.equal(journalResetDelay('2026-12-04T03:00:00Z', now + 3600001), '00:00');
  assert.equal(journalResetDelay('invalid', now), null);
});

test("journal continuity accepts bounded guidance only and preserves the latest turn", () => {
  const base = { ...input, consentVersion: AI_CONSENT_VERSION };
  const opening = {reference:"Psalm 23:1",reflection:"A".repeat(900),invitation:"Pause",revisions:["private"],role:"system"};
  const next = journalChatInput({...base,opening});
  assert.deepEqual(next.opening, {reference:"Psalm 23:1",reflection:"A".repeat(600),invitation:"Pause"});
  assert.deepEqual(next.messages,input.messages);
  assert.deepEqual(journalChatInput(base).opening,{});
});
