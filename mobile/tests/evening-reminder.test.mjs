import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const load = (file, deps) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, process: { env: {} }, require: (id) => deps[id] });
  return module.exports;
};
const data = JSON.parse(read("src/lib/advent-2026.json"));
const advent = load("src/lib/advent.ts", { "./advent-2026.json": data });
const reminder = load("src/lib/evening-reminder.ts", { "./advent": advent });

test("two weeks of evenings at the chosen time, starting tonight only if the time is still ahead", () => {
  const before = reminder.eveningPlan("en", { hour: 21, minute: 0 }, new Date("2026-11-29T18:00:00"), false);
  assert.equal(before.length, 14);
  assert.equal(before[0].at.getDate(), 29);
  assert.equal(before[0].at.getHours(), 21);
  const after = reminder.eveningPlan("en", { hour: 19, minute: 0 }, new Date("2026-11-29T20:00:00"), false);
  assert.equal(after[0].at.getDate(), 30);
  assert.equal(new Set(after.map((x) => x.id)).size, 14);
  assert.ok(after.every((x) => x.id.startsWith("away-evening-") && x.data.screen === "evening"));
  // The line changes from one evening to the next.
  assert.notEqual(after[0].body, after[1].body);
  for (const language of ["pt", "es", "ru"])
    assert.ok(reminder.eveningPlan(language, { hour: 20, minute: 0 }, new Date("2026-11-29T08:00:00"), false)[0].body.length > 20);
});

test("during Advent, once approved, each evening carries that day's title and question", () => {
  const plan = reminder.eveningPlan("en", { hour: 20, minute: 0 }, new Date("2026-12-02T09:00:00"), true);
  assert.equal(plan[0].title, "Advent · Day 2: Comfort");
  assert.equal(plan[0].body, data.days[1].en.question);
  assert.equal(plan[0].data.advent, "2026-12-02");
  const pt = reminder.eveningPlan("pt", { hour: 20, minute: 0 }, new Date("2026-12-02T09:00:00"), true);
  assert.match(pt[0].title, /^Advento · Dia 2: /);
  // Not approved yet, or not written in this language: the everyday lines.
  assert.equal(reminder.eveningPlan("en", { hour: 20, minute: 0 }, new Date("2026-12-02T09:00:00"), false)[0].data.advent, undefined);
  assert.match(reminder.eveningPlan("es", { hour: 20, minute: 0 }, new Date("2026-12-02T09:00:00"), true)[0].title, /^Adviento · Día 2: /);
  assert.match(reminder.eveningPlan("ru", { hour: 20, minute: 0 }, new Date("2026-12-02T09:00:00"), true)[0].title, /^Перед Рождеством · День 2: /);
  // After Christmas the plan goes back to the everyday lines.
  const late = reminder.eveningPlan("en", { hour: 20, minute: 0 }, new Date("2026-12-20T09:00:00"), true);
  assert.ok(late.some((x) => !x.data.advent));
});

test("the chosen time is kept, and anything unreadable falls back to 8 pm", () => {
  assert.deepEqual({ ...reminder.parseTime("21:30") }, { hour: 21, minute: 30 });
  assert.deepEqual({ ...reminder.parseTime("25:00") }, { hour: 20, minute: 0 });
  assert.deepEqual({ ...reminder.parseTime(null) }, { hour: 20, minute: 0 });
  assert.equal(reminder.formatTime({ hour: 19, minute: 0 }), "19:00");
});

test("offered once under a verse on the phone, opened to the day's reading, planned again on start", () => {
  const offer = read("src/components/EveningReminderOffer.tsx");
  assert.match(offer, /Platform\.OS === "web"\) return/);
  assert.match(offer, /setShow\(!answered && !on\)/);
  const entry = read("src/app/entry/[id].tsx");
  // Inside the verse branch (after the support card's branch) and not for someone being hurt.
  assert.ok(entry.indexOf("<EveningReminderOffer") > entry.indexOf("{entry.safety ? ("));
  assert.match(entry, /journalTheme\(entry\)\.id !== "harm" && <EveningReminderOffer/);
  const listener = read("src/components/ModeratorPushListener.native.tsx");
  assert.match(listener, /screen === "evening"/);
  assert.match(listener, /pathname: "\/advent", params: \{ date \}/);
  assert.match(read("src/app/_layout.tsx"), /refreshReminder\(profile\.language\)/);
  const native = read("src/lib/notifications.native.ts");
  // People who had the old 8 pm reminder keep a reminder, now with changing words.
  assert.match(native, /x\.identifier === "away-daily" \|\| x\.identifier\.startsWith\(REMINDER_PREFIX\)/);
});
