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

test("a waiting group plans nothing: it opens when its fourth member joins", () => {
  const forming = (count) => open({ status: "forming", count });
  assert.deepEqual(plan(forming(3), "en", "2026-12-04T12:00:00"), []);
  assert.deepEqual(plan(forming(4), "en", "2026-12-04T12:00:00"), []);
});

test("nothing is planned after the week, outside a group, or in a language without questions", () => {
  assert.deepEqual(plan(null, "en", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open({ ended: true }), "en", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open(), "ru", "2026-12-09T10:00:00"), []);
  assert.deepEqual(plan(open(), "en", "2026-12-14T10:00:00"), []);
  // A group that keeps meeting gets one note on the first morning of its extra week.
  assert.equal(plan(open({ week: 2, startsOn: "2026-12-14" }), "en", "2026-12-13T22:00:00").length, 1);
});

test("mornings are asked for, can be turned off, and a tap opens the group; Home has no group shortcut", () => {
  const native = read("src/lib/notifications.native.ts");
  assert.match(native, /export async function refreshWeekMornings\(plan: WeekReminder\[\]\) \{\s*if \(!\(await weekMorningsOn\(\)\)\) return;/);
  assert.match(native, /export async function disableWeekMornings\(\) \{\s*await setItem\(WEEK_KEY, "off"\);\s*await clearWeekMornings\(\);/);
  assert.match(read("src/components/ModeratorPushListener.native.tsx"), /data\?\.screen === "week"\)[\s\S]*?params: \{ groupId \}/);
  const screen = read("src/app/week.tsx");
  assert.match(screen, /Platform\.OS === "web" \|\| mornings === null \|\| !mine \|\| mine\.ended \? null/);
  assert.match(screen, /enableWeekMornings\(weekMorningsFor\(state, profile\.language\)\)/);
  const today = read("src/components/HomeToday.tsx");
  assert.match(today, /<AdventCard onOpen=\{onOpen\} \/>/);
  assert.match(today, /refreshWeekMornings\(weekMorningsFor/);
  assert.doesNotMatch(today, /WeekHomeLine|router\.(push|navigate)/);
});

test("while waiting, the person can ask to be told when the group opens", () => {
  const screen = read("src/app/week.tsx");
  assert.match(screen, /title=\{say\("tellMeOpen"\)\}[\s\S]*?registerMemberPush\(profile\.language\)[\s\S]*?enableWeekMornings\(weekMorningsFor\(state, profile\.language\)\)/);
  assert.match(screen, /alerts \? \(\s*<Text style=\{\[s\.muted, s\.centerText\]\}>\{say\("tellMeOpenOn"\)\}<\/Text>/);
  // The alert shows even when the app is open, and tapping it opens the group.
  const listener = read("src/components/ModeratorPushListener.native.tsx");
  assert.match(listener, /const supported = [^;]*screen === "week"/);
  assert.match(listener, /screen === "week"\)[\s\S]*?params: \{ groupId \}/);
});

test("several rooms keep one morning reminder per day and open the room named in the reminder", () => {
  const first = open({ id: "first" });
  const second = open({ id: "second", startsOn: "2026-12-09" });
  const mornings = reminder.weekMorningsFor({ mine: first, groups: [first, second] }, "en", new Date("2026-12-07T07:00:00"));
  assert.equal(mornings.length, 9);
  assert.equal(mornings[0].data.groupId, "first");
  assert.equal(mornings.at(-1).data.groupId, "second");
});
