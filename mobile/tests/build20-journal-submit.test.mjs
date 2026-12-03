import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const ts = createRequire(import.meta.url)("typescript");
const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
function load(path, mocks = {}, globals = {}) {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, Error, Date, setTimeout, clearTimeout, process: { env: {} }, require: name => mocks[name], ...globals });
  return module.exports;
}
const membership = load("lib/membership.ts");
const { submitJournalEntry } = load("lib/journal-entry-submit.ts", { "./membership": membership });
const draft = { id: "draft-stable-id", text: "A new prayer", createdAt: "2026-12-03T12:00:00Z", mood: "unsure", guidance: "local" };
test("a server quota denial never resolves a fallback, saves an entry or overwrites a draft", async () => {
  for (const original of [draft, { ...draft, response: { reflection: "Previously saved reflection" } }]) {
    const before = JSON.stringify(original);
    let resolves = 0, saves = 0;
    await assert.rejects(submitJournalEntry(original, {}, [], {
      request: async () => { throw Error("journal_entry_limit"); },
      resolve: async () => { resolves++; return { verse: {} }; },
      save: async () => { saves++; },
    }), /journal_entry_limit/);
    assert.equal(resolves, 0);
    assert.equal(saves, 0);
    assert.equal(JSON.stringify(original), before);
  }
});
test("successful guidance and reflection are committed together once, with a stable retry ID", async () => {
  const writes = [];
  const response = { verse: { text: "Scripture" }, reflection: "A personal reflection" };
  await submitJournalEntry(draft, {}, [], {
    request: async () => ({ path: "hope", reflection: response.reflection, passageIds: ["ROM.15.13"], actionIds: ["listen"] }),
    resolve: async entry => { assert.equal(entry.suggestedReflection, response.reflection); assert.equal(entry.guidance, "ai"); return response; },
    save: async (entry, keep) => { assert.equal(keep, true); writes.push(entry); },
  });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].id, draft.id);
  assert.equal(writes[0].response, response);
  assert.equal(writes[0].text, draft.text);
});
test("a provider outage can still save a permitted private entry, distinct from a quota rejection", async () => {
  let written;
  await submitJournalEntry(draft, {}, [], {
    request: async () => { throw Error("provider_busy"); },
    resolve: async entry => { assert.equal(entry.aiUnavailable, true); return { verse: null }; },
    save: async entry => { written = entry; },
  });
  assert.equal(written.text, draft.text);
  assert.equal(written.aiUnavailable, true);
});
test("composer blocking respects the actual enforced account, allowing admins and rollout-off accounts", () => {
  const { journalEntryBlocked } = load("lib/journal-allowance.ts", { "./journal-allowance-copy.json": {} });
  for (const plan of ["free", "pro"]) {
    const account = { plan, enforced: true, admin: false, entries: 0 };
    assert.equal(journalEntryBlocked(account), true);
    for (const change of [{ entries: 1 }, { admin: true }, { enforced: false }])
      assert.equal(journalEntryBlocked({ ...account, ...change }), false);
  }
  assert.equal(journalEntryBlocked(null), false);
});
test("a stalled membership request settles with Retry instead of hanging a tool indefinitely", async () => {
  let timeout, delay, cleared = false;
  const api = load("lib/membership.ts", {
    "./backend": { requireUser: () => new Promise(() => {}) },
  }, {
    setTimeout: (callback, ms) => { timeout = callback; delay = ms; return 7; },
    clearTimeout: id => { cleared = id === 7; },
  });
  const request = api.membershipStatus();
  assert.equal(delay, 12000);
  timeout();
  await assert.rejects(request, /membership_unavailable/);
  assert.equal(cleared, true);
});
test("generic Preview and Edit controls resolve for every room tradition and supported language", () => {
  const { roomCopy } = load("lib/burden-copy.ts", { "./content": { copy: (_, key) => key } });
  for (const language of ["en", "pt", "es", "ru"])
    for (const protestant of [true, false])
      for (const key of ["previewBurden", "editBurden"])
        assert.notEqual(roomCopy(language, key, protestant), key);
});
test("one paywall keeps checkout in its footer and never routes journal users to Courses and books", () => {
  const source = read("components/ProPaywall.tsx");
  assert.doesNotMatch(source, /<JournalLimitNotice|router.navigate\("\/library"\)/);
  assert.ok(source.indexOf("void purchase()") > source.indexOf("</ScrollView>"));
  assert.match(source, /view.showOffers && selected/);
  assert.match(read("components/DiaryPage.tsx"), /router.navigate\("\/history"\)/);
});
