import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const data = JSON.parse(read("src/lib/advent-2026.json"));
const module = { exports: {} };
runInNewContext(
  ts.transpileModule(read("src/lib/advent.ts"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
  { module, exports: module.exports, process: { env: {} }, require: (id) => (id === "./advent-2026.json" ? data : {}) },
);
const advent = module.exports;
const at = (iso) => new Date(iso + "T19:00:00");

test("25 days, 1 to 25 December, every day written in English and Portuguese", () => {
  assert.equal(data.days.length, 25);
  data.days.forEach((day, i) => {
    assert.equal(day.date, `2026-12-${String(i + 1).padStart(2, "0")}`);
    assert.ok(Object.hasOwn(data.weeks, day.week), day.date);
    for (const language of data.languages)
      for (const key of ["title", "reflection", "question", "prayer"])
        assert.ok(day[language][key]?.trim().length > 3, `${day.date} ${language} ${key}`);
  });
  // Portuguese prayers stay open to everyone, not only women or only men.
  // (The prayers are in the first person; "sozinhos" about other people is fine elsewhere.)
  assert.doesNotMatch(JSON.stringify(data.days.map((d) => d.pt.prayer)), /\b(?:obrigad[ao]|cansad[ao]|sozinh[ao])\b/i);
});

test("nothing is shown until the founders approve it, and never a later day", () => {
  // Approved by the founders on 29 Nov 2026 for English and Portuguese.
  assert.equal(data.approved, true);
  assert.equal(advent.adventToday("en", at("2026-12-03"), false), null);
  const today = advent.adventToday("en", at("2026-12-03"), true);
  assert.equal(today.number, 3);
  assert.equal(today.day.week, "hope");
  assert.equal(advent.adventToday("en", at("2026-11-30"), true), null);
  assert.equal(advent.adventToday("en", at("2026-12-26"), true), null);
  assert.equal(advent.adventDayFor("2026-12-10", "en", at("2026-12-03"), true), null);
  assert.equal(advent.adventDayFor("2026-12-02", "en", at("2026-12-03"), true).number, 2);
  // Spanish and Russian have their own text (drafted 30 Nov 2026).
  assert.equal(advent.adventToday("es", at("2026-12-03"), true).number, 3);
  assert.equal(advent.adventToday("ru", at("2026-12-03"), true).number, 3);
  for (const day of data.days)
    for (const lang of ["es", "ru"])
      for (const key of ["title", "reflection", "question", "prayer"]) assert.ok(day[lang][key].trim(), `${day.date} ${lang} ${key}`);
  for (const day of data.days.filter((d) => d.catholic?.en)) assert.ok(day.catholic.es && day.catholic.ru, day.date);
  // Las Posadas begin on 16 December: a note for Catholic readers in Spanish only.
  assert.deepEqual(Object.keys(data.days.find((d) => d.date === "2026-12-16").catholic), ["es"]);
  assert.equal(advent.adventApproved("true"), true);
  assert.equal(advent.adventApproved(undefined), true, "approved: shown without the preview switch");
});

test("each reading is taken from the reader's own Bible, with the right numbering", () => {
  const isaiah = data.days.find((d) => d.verses[0] === "ISA.9.2");
  assert.deepEqual([...advent.adventVerseIds(isaiah, "brenton", "en")], ["brenton:ISA.9.1"]);
  assert.deepEqual([...advent.adventVerseIds(isaiah, "dra", "en")], ["dra:ISA.9.2"]);
  const luke = data.days.find((d) => d.verses[0] === "LUK.2.10");
  // Brenton has no New Testament: those days come from the WEB.
  assert.deepEqual([...advent.adventVerseIds(luke, "brenton", "en")], ["web:LUK.2.10", "web:LUK.2.11"]);
  // Figueiredo and Torres Amat have no full reader: their language's Bible.
  assert.deepEqual([...advent.adventVerseIds(luke, null, "pt")], ["blivre:LUK.2.10", "blivre:LUK.2.11"]);
  const folder = { web: "bible", dra: "bible-dra", brenton: "bible-brenton", blivre: "bible-blivre", rv1909: "bible-rv1909", synodal: "bible-synodal" };
  for (const day of data.days)
    for (const collection of Object.keys(folder))
      for (const id of advent.adventVerseIds(day, collection, "en")) {
        const [source, ref] = id.split(":");
        const file = `src/generated/${folder[source]}/${ref.split(".")[0]}.json`;
        assert.ok(existsSync(root + file), `${day.date} ${id}`);
        assert.match(read(file), new RegExp(`"id":\\s*"(?:${source}:)?${ref.replace(/\./g, "\\.")}"`), `${day.date} ${id}`);
      }
});

test("Orthodox readers see the Nativity Fast; Catholic readers their feasts; explorers neither", () => {
  assert.equal(advent.adventFraming({ tradition: "orthodox" }), "orthodox");
  assert.equal(advent.adventFraming({ tradition: "protestant", faithChoice: "catholic" }), "catholic");
  assert.equal(advent.adventFraming({ tradition: "catholic", faithChoice: "exploring" }), "general");
  assert.match(advent.orthodoxNote("en"), /Nativity Fast/);
  assert.match(advent.orthodoxNote("pt"), /Jejum da Natividade/);
  assert.ok(data.days.find((d) => d.date === "2026-12-08").catholic.en.includes("Immaculate Conception"));
});

test("Home shows the card, the journal takes the question, and the screen sits behind sign-in", () => {
  const home = read("src/app/(tabs)/index.tsx");
  assert.match(home, /<HomeToday onOpen=\{\(\) => setInvitation\(false\)\} \/>/);
  assert.match(read("src/components/HomeToday.tsx"), /<AdventCard onOpen=\{onOpen\} \/>/);
  assert.match(read("src/app/_layout.tsx"), /"advent",/);
  const diary = read("src/components/DiaryPage.tsx");
  assert.match(diary, /useLocalSearchParams<\{ question\?: string \}>/);
  assert.doesNotMatch(diary, /copy\(lang, "prompt"\)\}/);
});

test("Orthodox readers get their own wording on the candle Sundays and Christmas Day", () => {
  const day = (date) => data.days.find((d) => d.date === date);
  for (const date of ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-25"]) {
    for (const lang of ["en", "pt", "es"]) {
      const own = advent.adventText(day(date), lang, true).reflection;
      assert.notEqual(own, advent.adventText(day(date), lang).reflection, `${date} ${lang}`);
      assert.doesNotMatch(own, /candle|vela|Merry Christmas|Feliz Natal|Feliz Navidad|Church has long paused/i, `${date} ${lang}`);
    }
  }
  // Everyone else keeps the original; the title, question and prayer never change.
  assert.match(advent.adventText(day("2026-12-06"), "en").reflection, /second candle/);
  assert.equal(advent.adventText(day("2026-12-25"), "en", true).title, advent.adventText(day("2026-12-25"), "en").title);
  // Russian is already written for the Nativity Fast.
  assert.doesNotMatch(JSON.stringify(data.days.map((d) => d.ru)), /свеч|Адвент|С Рождеством/);
  assert.match(read("src/app/advent.tsx"), /adventText\(current\.day, lang, framing === "orthodox"\)/);
  assert.match(day("2026-12-24").es.reflection, /Nochebuena/);
});

test("the row of opened days stays on every day, including day 1", async () => {
  const { readFile } = await import("node:fs/promises");
  const screen = await readFile(
    new URL("../src/app/advent.tsx", import.meta.url),
    "utf8",
  );
  // Shown whenever more than one day has opened, not only past day 1.
  assert.match(screen, /\{opened\.length > 1 && \(/);
  assert.doesNotMatch(screen, /current\.number > 1 &&/);
  assert.match(
    screen,
    /const opened = adventDays\.slice\(0, 25\)\.filter\(\(day\) => day\.date <= until\);/,
  );
});
