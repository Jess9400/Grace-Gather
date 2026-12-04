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
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    { module, exports: module.exports, require: (id) => deps[id] ?? {} });
  return module.exports;
};
const copy = load("src/lib/week-copy.ts");
const week = load("src/lib/week-together.ts", { "./week-together.json": data });
const reminder = load("src/lib/week-reminder.ts", { "./week-copy": copy, "./week-together": week });
const open = (extra = {}) => ({ topic: "lonely", language: "en", status: "open", startsOn: "2026-12-07", endsAt: null, week: 1, ended: false, count: 5, stay: null, staying: 0, ...extra });
const plan = (mine, lang, now) => JSON.parse(JSON.stringify(reminder.weekMorningPlan(mine, lang, new Date(now)).map((x) => ({ ...x, at: `${x.at.getFullYear()}-${x.at.getMonth() + 1}-${x.at.getDate()} ${x.at.getHours()}:00` }))));

test("an open group gets each remaining day's question at nine in the morning", () => {
  const mornings = plan(open(), "en", "2026-12-09T10:30:00"); // day 3, after nine
  assert.deepEqual(mornings.map((x) => x.at), ["2026-12-10 9:00", "2026-12-11 9:00", "2026-12-12 9:00", "2026-12-13 9:00"]);
  assert.equal(mornings[0].title, "Feeling lonely · Day 4 of 7");
  assert.equal(mornings[0].body, data.topics.lonely.days[3].question.en);
  assert.equal(mornings[0].id, "week-morning-2026-12-10");
  assert.deepEqual(mornings[0].data, { screen: "week" });
  // Before nine, today's question is still to come.
  assert.equal(plan(open(), "en", "2026-12-09T07:00:00")[0].at, "2026-12-9 9:00");
  assert.equal(plan(open(), "pt", "2026-12-07T07:00:00").length, 7);
  assert.match(plan(open(), "pt", "2026-12-07T07:00:00")[0].title, /^Sentindo-se só · Dia 1 de 7$/);
});

test("a waiting group is announced on its Monday only when it has enough people", () => {
  const forming = (count) => open({ status: "forming", count });
  assert.deepEqual(plan(forming(3), "en", "2026-12-04T12:00:00"), []);
  const mornings = plan(forming(4), "en", "2026-12-04T12:00:00");
  assert.equal(mornings.length, 1);
  assert.equal(mornings[0].at, "2026-12-7 9:00");
  assert.equal(mornings[0].body, "Your group opens today. Come and say hello.");
});

test("nothing is planned after the week, outside a group, or in a language without questions", () => {
  assert.deepEqual(plan(null, "en", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open({ ended: true }), "en", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open(), "ru", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open(), "en", "2026-12-14T10:00:00"), []);
  // A group that keeps meeting gets one note on the first morning of its extra week.
  assert.equal(plan(open({ week: 2, startsOn: "2026-12-14" }), "en", "2026-12-13T22:00:00").length, 1);
});

test("mornings are asked for, can be turned off, and a tap opens the group; Home has its line", () => {
  const native = read("src/lib/notifications.native.ts");
  assert.match(native, /export async function refreshWeekMornings\(plan: WeekReminder\[\]\) \{\s*if \(!\(await weekMorningsOn\(\)\)\) return;/);
  assert.match(native, /export async function disableWeekMornings\(\) \{\s*await setItem\(WEEK_KEY, "off"\);\s*await clearWeekMornings\(\);/);
  assert.match(read("src/components/ModeratorPushListener.native.tsx"), /data\?\.screen === "week"\) router\.push\("\/week"\);/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /Platform\.OS === "web" \|\| mornings === null \|\| !mine \|\| mine\.ended \? null/);
  assert.match(screen, /enableWeekMornings\(weekMorningPlan\(mine, profile\.language\)\)/);
  // Home: the group line shares the season line's place. When both show,
  // they are two slim rows in one box, so Home's fixed card never grows.
  const today = read("src/components/HomeToday.tsx");
  assert.match(today, /weekStateFor\(lang, 60000\)/);
  assert.match(today, /if \(season && group\)\s*return \(\s*<View style=\{s\.box\}>\s*<AdventCard slim onOpen=\{onOpen\} \/>\s*<View style=\{s\.divider\} \/>\s*<WeekHomeLine slim fresh=\{fresh\} state=\{group\} onOpen=\{onOpen\} \/>/);
  assert.match(today, /<AdventCard onOpen=\{onOpen\} \/>\s*\{group && <WeekHomeLine fresh=\{fresh\} state=\{group\} onOpen=\{onOpen\} \/>\}/);
});

test("east of UTC the opening note waits until the group has opened", () => {
  const before = process.env.TZ;
  try {
    // Sydney is 11 hours ahead in December: at 9 on Monday the group is not open yet.
    process.env.TZ = "Australia/Sydney";
    const [note] = reminder.weekMorningPlan(
      { topic: "lonely", language: "en", status: "forming", startsOn: "2026-12-07", endsAt: null, week: 1, ended: false, count: 4, stay: null, staying: 0 },
      "en",
      new Date("2026-12-04T00:00:00Z"),
    );
    assert.equal(note.at.toISOString(), "2026-12-07T00:10:00.000Z");
    assert.equal(note.id, "week-morning-2026-12-07");
    // In Los Angeles the group opened on Sunday afternoon; nine on Monday is right.
    process.env.TZ = "America/Los_Angeles";
    const [west] = reminder.weekMorningPlan(
      { topic: "lonely", language: "en", status: "forming", startsOn: "2026-12-07", endsAt: null, week: 1, ended: false, count: 4, stay: null, staying: 0 },
      "en",
      new Date("2026-12-04T00:00:00Z"),
    );
    assert.equal(west.at.toISOString(), "2026-12-07T17:00:00.000Z");
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
});
