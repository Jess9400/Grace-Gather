import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from '../mobile/node_modules/typescript/lib/typescript.js';
import { createContext, runInContext } from 'node:vm';
import { harmedWriting, HARM_ACTIONS } from '../shared/harm-writing.js';
import * as harmPolicy from '../supabase/functions/_shared/harm-writing.js';
import * as chatGeneration from '../supabase/functions/_shared/journal-chat-generation.js';
import * as chatPolicy from '../supabase/functions/_shared/journal-chat-policy.js';
import * as journeyPolicy from '../supabase/functions/_shared/journey-policy.js';
import * as unclearPolicy from '../supabase/functions/_shared/unclear-writing.js';
import { chooseJournalAction } from '../supabase/functions/_shared/journal-selection.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const map = JSON.parse(read('../supabase/functions/_shared/journal-map.json'));
const catalog = JSON.parse(read('../supabase/functions/_shared/journey-catalog.json'));
const harm = map.find((theme) => theme.id === 'harm');

test('abuse, assault and control are recognised in four languages', () => {
  for (const text of [
    'My husband hits me when he drinks', 'he beat me again last night', 'My boyfriend choked me',
    'I was raped last year', 'I have been sexually assaulted', 'my dad abused me as a kid',
    'He threatened to kill me', 'I am scared he will kill me', "I'm afraid of my husband",
    "I don't feel safe at home", 'He won’t let me see my friends', "I'm in an abusive marriage",
    'domestic violence',
    'Meu marido me bateu de novo', 'Ele me ameaçou', 'Fui estuprada', 'Não me sinto segura em casa',
    'Tenho medo do meu marido', 'Relacionamento abusivo',
    'Mi novio me golpeó', 'Fui violada', 'Tengo miedo de mi esposo', 'No me siento segura en casa',
    'Муж бьёт меня', 'Он меня избил', 'Меня изнасиловали', 'Боюсь мужа', 'Домашнее насилие',
  ]) assert.equal(harmedWriting(text), true, text);
});

test('ordinary conflict, hurt feelings and look-alike words keep their theme', () => {
  for (const text of [
    'We argued again and my son won’t talk to me', 'He hurt my feelings', 'She lied to me and I feel betrayed',
    'My boss pushes me to do better', 'The waves hit me hard at the beach', 'The song really hit me',
    'I snapped at my sister and regret it', 'me pegó un resfriado', 'Vou cortar o cabelo',
    'Estou com medo da prova', 'Боюсь экзамена', 'I am safe at home now and grateful',
  ]) assert.equal(harmedWriting(text), false, text);
});

test('the app and the server use the same abuse check', () => {
  const source = read('../shared/harm-writing.js');
  for (const copy of ['../mobile/src/generated/harm-writing.js', '../supabase/functions/_shared/harm-writing.js'])
    assert.equal(read(copy), source, copy);
  assert.equal(read('../mobile/src/generated/journal-map.json'), read('../supabase/functions/_shared/journal-map.json'));
});

test('the harm theme has a protective verse and offers only private steps', () => {
  // Psalm 34:18, already explained and transcribed in every edition.
  assert.equal(harm.verse, 'PSA.34.18');
  assert.ok(HARM_ACTIONS.includes(harm.main) && HARM_ACTIONS.includes(harm.private));
  for (const main of ['A15', 'A04', 'A20', 'A25', 'A27', 'A18', 'A14'])
    assert.ok(HARM_ACTIONS.includes(chooseJournalAction({ ...harm, main }, { connectedActions: true })), main);
  assert.equal(chooseJournalAction(harm, { privateOnly: true }), 'A03');
  const preferences = { language: 'en', scriptureLanguage: 'en', tradition: 'protestant', edition: catalog.editions.find((e) => e.language === 'en' && e.traditions.includes('protestant')).id };
  const reply = journeyPolicy.recommendations({ path: 'sad', themeId: 'harm', actionId: 'A15', support: false }, preferences, catalog, true, ['A07']);
  assert.ok(HARM_ACTIONS.includes(reply.suggestedAction));
});

test('a follow-up about being hurt never suggests a public step', () => {
  const preferences = { language: 'en', scriptureLanguage: 'en', tradition: 'protestant', edition: catalog.editions.find((e) => e.language === 'en' && e.traditions.includes('protestant')).id };
  const input = chatPolicy.journalChatInput({
    text: 'My husband hits me', preferences, consentVersion: journeyPolicy.AI_CONSENT_VERSION,
    messages: [{ role: 'user', content: 'I have nobody to talk to about it' }], previousActions: [],
    supportsConnectedActions: true, supportsGatheringAction: true,
  });
  // With the harm theme, Confession becomes a private step in their control.
  const reply = chatPolicy.journalChatReply({ reply: 'It is not your fault.', actionId: 'A04', support: false, path: 'sad', themeId: 'harm', privateOnly: false }, input, catalog);
  assert.ok(reply.actionId === null || HARM_ACTIONS.includes(reply.actionId), String(reply.actionId));
  // Even when the model names another theme, a public step is dropped.
  for (const [themeId, actionId] of [['lonely', 'A04'], ['lonely', 'A25'], ['anxiety', 'A15']]) {
    const other = chatPolicy.journalChatReply({ reply: 'It is not your fault.', actionId, support: false, path: 'sad', themeId, privateOnly: false }, input, catalog);
    assert.ok(other.actionId === null || HARM_ACTIONS.includes(other.actionId), `${themeId} ${actionId} -> ${other.actionId}`);
  }
  const privateReply = chatPolicy.journalChatReply({ reply: 'It is not your fault.', actionId: 'A08', support: false, path: 'sad', themeId: 'harm', privateOnly: false }, input, catalog);
  assert.ok([null, 'A08', 'A03', 'A07', 'A09'].includes(privateReply.actionId));
});

test('when the day’s replies are used up, danger and abuse are still recognised instead of an upgrade', async () => {
  let handler, limit = false, providerReply = {}, calls = 0;
  const ctx = createContext({ exports: {}, JSON, Deno: { env: { get: () => undefined } }, require: (id) => {
    if (id.endsWith('http.ts')) return { serve: (fn) => (handler = fn), identity: async () => ({ user: { id: 'u' }, service: {}, client: { rpc: async () => ({ data: true, error: null }) } }), json: (body, status = 200) => new Response(JSON.stringify(body), { status }) };
    if (id.endsWith('pro-membership.ts')) return { refreshPaidMembership: async () => ({}), reserveJournal: async () => { if (limit) throw Error('journal_entry_limit'); return { id: 'hold', replay: false }; }, finishJournal: async () => {} };
    if (id.endsWith('unclear-writing.js')) return unclearPolicy;
    if (id.endsWith('harm-writing.js')) return harmPolicy;
    if (id.endsWith('journal-chat-policy.js')) return chatPolicy;
    if (id.endsWith('journal-chat-generation.js')) return chatGeneration;
    if (id.endsWith('journey-policy.js')) return journeyPolicy;
    if (id.endsWith('journal-map.json')) return map;
    if (id.endsWith('journey-catalog.json')) return catalog;
    if (id.endsWith('qwen.ts')) return { reserveAI: async () => {}, qwen: async () => { calls++; return JSON.stringify(providerReply); }, aiError: (error) => new Response(JSON.stringify({ error: error.message }), { status: error.message === 'journal_entry_limit' ? 402 : 503 }) };
    throw Error(id);
  } });
  runInContext(ts.transpileModule(read('../supabase/functions/llm-journey/index.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, ctx);
  const preferences = { language: 'en', scriptureLanguage: 'en', tradition: 'protestant', edition: catalog.editions.find((e) => e.language === 'en' && e.traditions.includes('protestant')).id };
  const send = (text) => handler(new Request('https://example.test', { method: 'POST', headers: { authorization: 'Bearer t' }, body: JSON.stringify({ text, preferences, consentVersion: journeyPolicy.AI_CONSENT_VERSION, entryId: 'e1' }) }));

  // With replies left, abuse gets the harm theme even when the model says conflict.
  providerReply = { path: 'sad', themeId: 'conflict', actionId: 'A15', support: false, privateOnly: false, financialStress: false };
  const normal = await (await send('My husband hits me and then says sorry')).json();
  assert.equal(normal.themeId, 'harm');
  assert.ok(HARM_ACTIONS.includes(normal.suggestedAction));

  limit = true;
  // Indirect danger the word list misses: the safety screen finds it, no upgrade.
  providerReply = { danger: true, harmed: false };
  const danger = await send('everything is dark and I have a plan for tonight');
  assert.equal(danger.status, 200);
  assert.equal((await danger.json()).support, true);
  // Abuse the phrase list misses, found by the screen: the harm theme, no upgrade.
  providerReply = { danger: false, harmed: true };
  const harmed = await (await send('he keeps my passport and I cannot leave the house')).json();
  assert.equal(harmed.themeId, 'harm');
  // Abuse the phrase list catches needs no screening call at all.
  const before = calls;
  assert.equal((await (await send('My boyfriend choked me')).json()).themeId, 'harm');
  assert.equal(calls, before);
  // An ordinary entry over the limit is still offered the upgrade, as before.
  providerReply = { danger: false, harmed: false };
  const ordinary = await send('Work was long today and I am tired');
  assert.equal(ordinary.status, 402);
  // If the screen itself fails, the limit stands as before.
  providerReply = 'not json';
  assert.equal((await send('Work was long again')).status, 402);
});
