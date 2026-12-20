import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
test("saving a journal entry and returning Home never schedules an upgrade", () => {
  for (const file of ["src/components/DiaryPage.tsx", "src/app/(tabs)/index.tsx"])
    assert.doesNotMatch(read(file), /noteFirstEntry|offerOnHome|first_entry|first-entry-offer/);
  const reader = read("src/app/(tabs)/bible.tsx");
  assert.doesNotMatch(reader, /requireProAction|showUpgrade|offerOnHome/);
});

test("the paywall leads with what people come for, says what stays free, in every language", () => {
  const copy = JSON.parse(read("src/lib/membership-copy.json"));
  for (const lang of ["en", "pt", "es", "ru"])
    for (const key of ["title", "intro", "devotional", "together", "journal", "study", "context", "alwaysFree"]) assert.ok(copy[lang][key]?.trim(), `${lang} ${key}`);
  assert.equal(copy.en.title, "Every door is open");
  assert.match(copy.en.alwaysFree, /^Always free: your journal, Advent, prayer, candles and community/);
  const paywall = read("src/components/ProPaywall.tsx");
  assert.match(paywall, /\[c\.devotional, c\.together, c\.journal, c\.study, c\.context, markCopy\[profile\.language\]\.benefit\]/);
  const marks = JSON.parse(read("src/lib/study-marks-copy.json"));
  for (const lang of ["en", "pt", "es", "ru"]) assert.ok(marks[lang].benefit.trim());
  assert.match(paywall, /\{c\.alwaysFree\} \{c\.keep\}/);
});
