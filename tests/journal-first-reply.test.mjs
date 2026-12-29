import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from '../mobile/node_modules/typescript/lib/typescript.js';
import { createContext, runInContext } from 'node:vm';
import * as harmPolicy from '../supabase/functions/_shared/harm-writing.js';
import * as chatGeneration from '../supabase/functions/_shared/journal-chat-generation.js';
import * as chatPolicy from '../supabase/functions/_shared/journal-chat-policy.js';
import * as journeyPolicy from '../supabase/functions/_shared/journey-policy.js';
import * as unclearPolicy from '../supabase/functions/_shared/unclear-writing.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const map = JSON.parse(read('../supabase/functions/_shared/journal-map.json'));
const catalog = JSON.parse(read('../supabase/functions/_shared/journey-catalog.json'));

test('one reply before an account: consent, safety and limits come before any AI call', async () => {
  let handler, calls = 0, allowed = true, reserved = [], identityCalls = 0;
  const ctx = createContext({ exports: {}, JSON, TextEncoder, crypto, Array, Uint8Array, Deno: { env: { get: () => undefined } }, require: (id) => {
    if (id.endsWith('http.ts')) return {
      serve: (fn) => (handler = fn),
      identity: async () => { identityCalls++; throw Error('unauthorized'); },
      admin: () => ({ rpc: async (name, args) => { reserved.push([name, args]); return { data: allowed, error: null }; } }),
      apiKey: () => 'secret',
      json: (body, status = 200) => new Response(JSON.stringify(body), { status }),
    };
    if (id.endsWith('pro-membership.ts')) return { refreshPaidMembership: async () => ({}), reserveJournal: async () => ({ id: 'h', replay: false }), finishJournal: async () => {} };
    if (id.endsWith('unclear-writing.js')) return unclearPolicy;
    if (id.endsWith('harm-writing.js')) return harmPolicy;
    if (id.endsWith('journal-chat-policy.js')) return chatPolicy;
    if (id.endsWith('journal-chat-generation.js')) return chatGeneration;
    if (id.endsWith('journey-policy.js')) return journeyPolicy;
    if (id.endsWith('journal-map.json')) return map;
    if (id.endsWith('journey-catalog.json')) return catalog;
    if (id.endsWith('qwen.ts')) return { reserveAI: async () => {}, qwen: async () => { calls++; return JSON.stringify({ path: 'lonely', themeId: 'lonely', actionId: 'A07', support: false, privateOnly: false, financialStress: false, reflection: '' }); }, aiError: (error) => new Response(JSON.stringify({ error: error.message }), { status: error.message === 'rate_limited' ? 429 : 400 }) };
    throw Error(id);
  } });
  runInContext(ts.transpileModule(read('../supabase/functions/llm-journey/index.ts'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText, ctx);
  const preferences = { language: 'en', scriptureLanguage: 'en', tradition: 'protestant', edition: catalog.editions.find((e) => e.language === 'en' && e.traditions.includes('protestant')).id };
  const device = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
  const send = (body) => handler(new Request('https://example.test/llm-journey?first=1', { method: 'POST', headers: { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }, body: JSON.stringify(body) }));
  const base = { text: 'I feel so alone since I moved', preferences, consentVersion: journeyPolicy.AI_CONSENT_VERSION, device };

  // Without the consent version nothing is reserved or sent.
  assert.equal((await send({ ...base, consentVersion: undefined })).status, 400);
  // Without a phone ID, likewise.
  assert.equal((await send({ ...base, device: 'x' })).status, 400);
  // Danger never reaches the AI.
  assert.equal((await (await send({ ...base, text: 'I want to kill myself tonight' })).json()).support, true);
  assert.equal(calls, 0);
  assert.equal(reserved.length, 0);

  const ok = await send(base);
  assert.equal(ok.status, 200);
  const body = await ok.json();
  assert.equal(body.themeId, 'lonely');
  // One theme call, plus one quiet rewrite when the reflection is missing.
  assert.ok(calls >= 1 && calls <= 2);
  const used = calls;
  // Only hashes reach the database, never the address or the phone ID.
  const [name, args] = reserved[0];
  assert.equal(name, 'reserve_first_reply');
  assert.match(args.p_network, /^[0-9a-f]{64}$/);
  assert.match(args.p_device, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(args), /203\.0\.113|6f1c2a34/);

  // Over the limit: no AI call.
  allowed = false;
  assert.equal((await send(base)).status, 429);
  assert.equal(calls, used);
  // Never touches the member path (no account needed, no follow-ups).
  assert.equal(identityCalls, 0);
});
