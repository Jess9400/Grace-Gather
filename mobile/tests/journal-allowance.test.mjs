import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const ts = createRequire(import.meta.url)("typescript");
const read = path => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
const copy = JSON.parse(read("lib/journal-allowance-copy.json"));
function load(path, mocks, globals = {}) {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(path), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, Intl, Date, require: name => mocks[name], ...globals });
  return module.exports;
}
const { journalAllowance, journalLimitNotice } = load("lib/journal-allowance.ts", { "./journal-allowance-copy.json": copy });
const pro = { plan: "pro", admin: false, enforced: true, entries: 2, followups: 0, resetsAt: "2026-12-03T03:00:00Z" };
test("the final daily notice appears only when both independent pools are exhausted", () => {
  for (const entries of [2, 1]) {
    const result = journalLimitNotice("journal_followup_limit", { ...pro, entries }, "en");
    assert.equal(result.exhausted, false);
    assert.equal(result.canWrite, true);
    assert.equal(result.entries, entries);
    assert.notEqual(result.title, copy.en.doneTitle);
    assert.match(result.intro, /3 follow-up replies/);
  }
  const final = journalLimitNotice("journal_followup_limit", { ...pro, entries: 0 }, "en");
  assert.equal(final.exhausted, true);
  assert.equal(final.title, copy.en.doneTitle);
  assert.equal(final.canWrite, false);
});
test("using all entries still leaves follow-ups available for existing conversations", () => {
  const result = journalLimitNotice("journal_entry_limit", { ...pro, entries: 0, followups: 2 }, "en");
  assert.equal(result.exhausted, false);
  assert.equal(result.title, copy.en.entryTitle);
  assert.equal(result.followups, 2);
  assert.equal(result.reset, copy.en.entryReset);
});
test("Free upsells, monthly limits, inactive rollout, admins and unavailable status retain their own presentation", () => {
  for (const value of [null, { ...pro, plan: "free" }, { ...pro, enforced: false }, { ...pro, admin: true }])
    assert.equal(journalLimitNotice("journal_followup_limit", value, "en"), null);
  assert.equal(journalLimitNotice("study_monthly_limit", pro, "en"), null);
  assert.equal(journalAllowance({ ...pro, entries: NaN }, "en"), null);
  assert.equal(journalAllowance({ ...pro, enforced: false }, "en"), null);
  assert.equal(journalAllowance({ ...pro, plan: "free", entries: 0, followups: 1 }, "en").replyLabel, copy.en.replyOne);
});
test("all four languages explain the shared daily pool and use actual remaining counts", () => {
  const keys = Object.keys(copy.en).sort();
  for (const language of ["en", "pt", "es", "ru"]) {
    assert.deepEqual(Object.keys(copy[language]).sort(), keys);
    for (const value of Object.values(copy[language])) assert.ok(value.trim());
    assert.match(copy[language].rule, /3/);
    for (const entries of [2, 1, 0]) {
      const result = journalLimitNotice("journal_followup_limit", { ...pro, entries }, language);
      assert.equal(result.entries, entries);
      assert.ok(result.title);
      assert.ok(result.reset.includes("{date}"));
    }
    assert.match(journalAllowance({ ...pro, entries: 2, followups: 1 }, language).summary, /2 .*1 /);
  }
  assert.equal(journalAllowance(pro, "ru").entryLabel, copy.ru.entryFew);
});

test("journal and membership allowance formatting works without Hermes' missing Intl.PluralRules", () => {
  for (const Intl of [undefined, {}, { PluralRules() { throw Error("unsupported on device"); } }]) {
    const native = load("lib/journal-allowance.ts", { "./journal-allowance-copy.json": copy }, { Intl });
    for (const language of ["en", "pt", "es", "ru"]) {
      for (const plan of ["free", "pro"]) {
        const member = { ...pro, plan };
        assert.match(native.journalAllowance(member, language).summary, /2 .*0 /);
        // Opening Profile → Manage membership runs this on every render.
        assert.equal(native.journalLimitNotice("membership", member, language), null);
        if (plan === "pro") {
          for (const entries of [2, 1, 0])
            assert.equal(native.journalLimitNotice("journal_followup_limit", { ...member, entries }, language).entries, entries);
        }
      }
    }
  }
});

test("allowance labels retain correct singular and Russian one/few/many forms without Intl", () => {
  for (const language of ["en", "pt", "es"])
    for (const count of [0, 1, 2, 3]) {
      const result = journalAllowance({ ...pro, entries: count, followups: count }, language);
      assert.equal(result.entryLabel, count === 1 ? copy[language].entryOne : copy[language].entryMany);
      assert.equal(result.replyLabel, count === 1 ? copy[language].replyOne : copy[language].replyMany);
    }
  for (const [count, form] of [[0, "Many"], [1, "One"], [2, "Few"], [3, "Few"], [4, "Few"], [5, "Many"], [11, "Many"], [12, "Many"], [14, "Many"], [21, "One"], [22, "Few"]]) {
    const result = journalAllowance({ ...pro, entries: count, followups: count }, "ru");
    assert.equal(result.entryLabel, copy.ru["entry" + form]);
    assert.equal(result.replyLabel, copy.ru["reply" + form]);
  }
});

const settled = () => new Promise(setImmediate);
function hook(status) {
  let cleanup, foreground, account, calls = 0;
  const updates = [], timers = new Map();
  let now = Date.parse("2026-12-02T12:00:00Z"), serial = 0;
  const module = load("lib/use-journal-allowance.ts", {
    react: { useState: initial => [initial, value => updates.push(value)], useCallback: fn => fn },
    "react-native": { AppState: { addEventListener: (_, fn) => { foreground = fn; return { remove() {} }; } } },
    "expo-router": { useFocusEffect: fn => { cleanup = fn(); } },
    "./backend": { backend: {} },
    "./membership": {
      proBillingUIEnabled: () => true,
      membershipStatus: () => status(calls++),
      subscribeMembershipAccount: fn => { account = fn; return { unsubscribe() {} }; },
    },
  }, {
    Date: class extends Date { static now() { return now; } },
    setTimeout: (fn, delay) => { const id = ++serial; timers.set(id, { fn, delay }); return id; },
    clearTimeout: id => timers.delete(id),
  });
  module.useJournalAllowance(true, "saved-entry:4");
  return { updates, timers, calls: () => calls, leave: () => cleanup(), foreground: () => foreground("active"), switchAccount: () => account(), advance: () => { now = Date.parse(pro.resetsAt) + 1000; } };
}
test("an open saved conversation refreshes at reset and on returning to the app", async () => {
  const h = hook(async call => ({ ...pro, followups: call ? 3 : 0 }));
  await settled();
  assert.equal(h.updates.at(-1).followups, 0);
  assert.equal(h.timers.size, 1);
  h.advance();
  [...h.timers.values()][0].fn();
  await settled();
  assert.equal(h.updates.at(-1).followups, 3);
  h.foreground();
  await settled();
  assert.equal(h.calls(), 3);
  h.leave();
  assert.equal(h.timers.size, 0);
});
test("stale status cannot leak across account switches or after leaving the entry", async () => {
  let resolve;
  const h = hook(call => call === 0 ? new Promise(done => { resolve = done; }) : Promise.resolve({ ...pro, plan: "free", followups: 1 }));
  h.switchAccount();
  await settled();
  resolve(pro);
  await settled();
  assert.equal(h.updates.at(-1).plan, "free");
  h.leave();
  const updates = h.updates.length;
  h.foreground();
  await settled();
  assert.equal(h.updates.length, updates);
});
