import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const ts = createRequire(import.meta.url)("../node_modules/typescript");
const module = { exports: {} };
runInNewContext(ts.transpileModule(read("src/lib/first-entry-offer.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module, exports: module.exports, require: () => ({}) });
const { calmEntry } = module.exports;

test("Pro is offered after a first entry only when that entry was calm", () => {
  for (const mood of ["grateful", "peaceful", "hopeful"]) assert.equal(calmEntry({ mood }), true, mood);
  for (const mood of ["sad", "lonely", "anxious", "overwhelmed", "hopeless", "unsure", undefined]) assert.equal(calmEntry({ mood }), false, String(mood));
  assert.equal(calmEntry({ mood: "grateful", safety: { kind: "crisis" } }), false, "never after the support card");
  assert.equal(calmEntry({ mood: "hopeful", themeId: "harm" }), false, "never after the abuse theme");
});

test("the offer is once, never with purchases off or for Pro members, and waits for Home", () => {
  const offer = read("src/lib/first-entry-offer.ts");
  assert.match(offer, /if \(!proBillingUIEnabled\(\) \|\| !calmEntry\(entry\)\) return;/);
  assert.match(offer, /if \(!proBillingUIEnabled\(\) \|\| \(await getItem\(KEY\)\) !== "pending"\) return;\s*await setItem\(KEY, "shown"\);/);
  assert.match(offer, /if \(member\.admin \|\| member\.plan === "pro"\) return;/);
  assert.match(offer, /showUpgrade\("first_entry"\)/);
  assert.match(read("src/components/DiaryPage.tsx"), /if \(first\) await noteFirstEntry\(entry\)/);
  assert.match(read("src/app/(tabs)/index.tsx"), /offerOnHome\(\(\) => active\)/);
  assert.match(read("src/app/(tabs)/index.tsx"), /active = false; clearTimeout\(wait\)/);
});

test("a delayed Home promotion cannot appear after leaving for free Bible reading", async () => {
  for (const leave of [false, true]) {
    let resolve, focused = true, shown = 0;
    const lookup = new Promise(done => { resolve = done; });
    const subject = { exports: {} };
    runInNewContext(ts.transpileModule(read("src/lib/first-entry-offer.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, {
      module: subject, exports: subject.exports,
      require: name => name === "./storage"
        ? { getItem: async () => "pending", setItem: async () => {} }
        : { proBillingUIEnabled: () => true, membershipStatus: () => lookup, showUpgrade: () => shown++ },
    });
    const offer = subject.exports.offerOnHome(() => focused);
    await new Promise(setImmediate);
    if (leave) focused = false;
    resolve({ plan: "free", admin: false });
    await offer;
    assert.equal(shown, leave ? 0 : 1);
  }
  const reader = read("src/app/(tabs)/bible.tsx");
  assert.doesNotMatch(reader, /requireProAction|showUpgrade|offerOnHome/);
});

test("the paywall leads with what people come for, says what stays free, in every language", () => {
  const copy = JSON.parse(read("src/lib/membership-copy.json"));
  for (const lang of ["en", "pt", "es", "ru"])
    for (const key of ["title", "intro", "devotional", "together", "journal", "study", "context", "alwaysFree"]) assert.ok(copy[lang][key]?.trim(), `${lang} ${key}`);
  assert.equal(copy.en.title, "Grow closer to God, a little each day");
  assert.match(copy.en.alwaysFree, /^Always free: your journal, Advent, prayer, candles and community/);
  const paywall = read("src/components/ProPaywall.tsx");
  assert.match(paywall, /\[c\.devotional, c\.together, c\.journal, c\.study, c\.context, markCopy\[profile\.language\]\.benefit\]/);
  const marks = JSON.parse(read("src/lib/study-marks-copy.json"));
  for (const lang of ["en", "pt", "es", "ru"]) assert.ok(marks[lang].benefit.trim());
  assert.match(paywall, /\{c\.alwaysFree\} \{c\.keep\}/);
});
