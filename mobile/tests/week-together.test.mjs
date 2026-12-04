import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const data = JSON.parse(read("src/lib/week-together.json"));
const ts = createRequire(import.meta.url)("../node_modules/typescript");
const load = (file, deps = {}) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true } }).outputText,
    { module, exports: module.exports, require: (id) => deps[id] ?? {} });
  return module.exports;
};
const week = load("src/lib/week-together.ts", { "./week-together.json": data });
const copy = load("src/lib/week-copy.ts");

test("every topic has seven days, each with a question, a step toward someone, and a verse, in every language", () => {
  assert.deepEqual(data.languages, ["en", "pt"]);
  for (const [id, topic] of Object.entries(data.topics)) {
    assert.equal(topic.days.length, 7, id);
    for (const lang of data.languages) {
      assert.ok(topic.title[lang] && topic.lead[lang], `${id} ${lang}`);
      topic.days.forEach((day, i) => {
        for (const part of [day.name, day.question, day.then, day.verse.ref, day.verse.text])
          assert.ok(part[lang]?.trim(), `${id} day ${i + 1} ${lang}`);
        assert.match(day.question[lang], /\?/, `${id} day ${i + 1} ${lang} asks something`);
      });
    }
  }
  assert.equal(week.weekTopic("lonely", "pt").days[0].question, "De onde você escreve, e o que fez você escolher este grupo?");
  assert.equal(week.weekTopic("nothing", "en"), null);
  // Other languages wait for their own questions rather than showing English.
  assert.equal(week.weekLanguage("ru"), null);
  assert.equal(week.weekLanguage("es"), null);
  assert.equal(week.weekLanguage("pt"), "pt");
});

test("the day of the week follows the person's own calendar, from 1 to 7", () => {
  const at = (s) => new Date(s);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-07T08:00:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-07T23:59:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-09T00:01:00")), 3);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-13T21:00:00")), 7);
  // West of UTC the room opens on Sunday evening; that is still day 1. A slow close stays on day 7.
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-06T21:00:00")), 1);
  assert.equal(week.weekDayNumber("2026-12-07", at("2026-12-15T09:00:00")), 7);
});

test("the card says how close a group is to opening", () => {
  assert.equal(copy.weekFormingLine("en", 0), "Be the first. It opens with 4.");
  assert.equal(copy.weekFormingLine("en", 2), "2 are in. It opens with 4.");
  assert.equal(copy.weekFormingLine("en", 3), "3 are in. One more and it opens.");
  assert.equal(copy.weekFormingLine("en", 5), "5 are in. It opens Monday.");
  assert.equal(copy.weekFormingLine("pt", 3), "3 já entraram. Falta só mais uma pessoa.");
  assert.equal(copy.weekCopy("en", "keepBody", { n: 3, m: 5 }), "If most of you say yes, this group stays open another week. 3 of 5 have said yes.");
});

test("the group sits on the Gather tab, is for adults, and keeps people safe", () => {
  assert.match(read("src/app/(tabs)/gatherings.tsx"), /<Body>\{c\("gatherIntro"\)\}<\/Body>\s*\{\/\*[^*]*\*\/\}\s*<WeekCard \/>/);
  assert.match(read("src/app/_layout.tsx"), /"week",\s*"week-people",/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /const ready = isAdult && \(!needsName \|\| name\.trim\(\)\.length >= 2\);/);
  assert.match(screen, /if \(needsSupport\(text\)\) setSupport\(true\);/);
  assert.match(screen, /\{support && <HelpLine gentle \/>\}/);
  assert.match(screen, /weekSafety\("report", m\.id\)/);
  assert.match(screen, /weekSafety\("block", m\.id\)/);
  // Friends are requested the ordinary way; nothing picks or matches people.
  const people = read("src/app/week-people.tsx");
  assert.match(people, /weekCommand\("befriend", \{ member: m\.key \}\)/);
  assert.doesNotMatch(screen + people, /match|chose each other/i);
  // Nobody is tracked for what they write: only that they joined, and the topic.
  assert.match(screen, /track\("week_joined", \{ topic: topic\.id \}\);/);
});
