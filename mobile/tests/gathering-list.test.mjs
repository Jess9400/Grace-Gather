import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("typescript");
const source = readFileSync(new URL("../src/lib/gathering-list.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
function loadGatheringList(globals = {}) {
  const module = { exports: {} };
  runInNewContext(compiled, { module, exports: module.exports, ...globals });
  return module.exports;
}
const { gatheringCountdown, isPersonalSession, nextSessionPerSeries } = loadGatheringList();

test("session dates render on runtimes without Intl formatRange", () => {
  class DateTimeFormat {
    format(date) { return date.toISOString(); }
  }
  const { gatheringSchedule } = loadGatheringList({ Intl: { DateTimeFormat } });
  const start = "2026-12-07T23:45:00.000Z";
  const end = "2026-12-08T00:45:00.000Z";
  assert.equal(gatheringSchedule(start, end, "en"), start + " – " + end);
  assert.equal(gatheringSchedule("invalid", end, "en"), "");
  assert.equal(gatheringSchedule(start, "invalid", "en"), start);
  assert.equal(gatheringSchedule(end, start, "en"), end);
});
test("recurring gatherings show the next occurrence once without merging unrelated gatherings", () => {
  const sessions = [
    { id: "b", series_id: "weekly", starts_at: "2026-12-18T10:00:00Z" },
    { id: "a", series_id: "weekly", starts_at: "2026-12-11T10:00:00Z" },
    { id: "other", series_id: null, starts_at: "2026-12-12T10:00:00Z" },
  ];
  assert.deepEqual(Array.from(nextSessionPerSeries(sessions), item => item.id), ["a", "other"]);
  assert.deepEqual(Array.from(nextSessionPerSeries([sessions[0]]), item => item.id), ["b"]);
});

test("personal sessions include reservations and hosting, retaining each series date in the calendar", () => {
  const now = Date.parse("2026-12-11T10:30:00Z");
  const session = (id, day, extra) => ({
    id, starts_at: "2026-12-" + day + "T10:00:00Z",
    ends_at: "2026-12-" + day + "T11:00:00Z", status: "published", ...extra,
  });
  const rows = [
    session("unreserved", 12, { series_id: "reserved" }),
    session("reserved-next", 19, { series_id: "reserved", reserved: true }),
    session("reserved-later", 26, { series_id: "reserved", reserved: true }),
    session("hosting-live", 11, { series_id: "hosting", hosting: true }),
    session("hosting-later", 18, { series_id: "hosting", hosting: true }),
    session("expired", 10, { reserved: true }),
    session("cancelled", 20, { reserved: true, status: "cancelled" }),
    session("invite", 13, { reserved: true, visibility: "invite" }),
  ];
  const upcoming = rows.filter((row) => isPersonalSession(row, now));
  const ids = (items) => Array.from(items, ({ id }) => id);
  assert.deepEqual(ids(upcoming), ["reserved-next", "reserved-later", "hosting-live", "hosting-later", "invite"]);
  assert.deepEqual(ids(nextSessionPerSeries(upcoming)), ["hosting-live", "invite", "reserved-next"]);
  const later = upcoming.filter((row) => row.starts_at.startsWith("2026-12-26"));
  assert.deepEqual(ids(nextSessionPerSeries(later)), ["reserved-later"]);
  const followingWeek = upcoming.filter((row) => isPersonalSession(row, Date.parse("2026-12-18T09:00:00Z")));
  assert.deepEqual(ids(nextSessionPerSeries(followingWeek)), ["hosting-later", "reserved-next"]);
});

test("the personal calendar keeps individual dates and Your people opens the existing session route", () => {
  const read = (path) => readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
  const calendar = read("app/my-calendar.tsx");
  assert.match(calendar, /const visible = nextSessionPerSeries\(\s*upcoming\.filter/);
  assert.match(calendar, /gatherings=\{upcoming\}/);
  assert.match(calendar, /visible\.map[\s\S]*?<GatheringSessionCard/);
  assert.match(read("app/friends.tsx"), /view === "groups" \?[\s\S]*?<PersonalGroups/);
  const sessions = read("components/PersonalGroups.tsx");
  assert.match(sessions, /nextSessionPerSeries\(\(sessions \?\? \[\]\)\.filter/);
  assert.match(sessions, /<GatheringSessionCard/);
  assert.match(sessions, /pathname: "\/gathering\/\[id\]", params: \{ id: item\.session\.id \}/);
  assert.match(sessions, /weekGroups\(week\)\.filter\(\(group\) => !group\.ended/);
  assert.match(sessions, /Date\.parse\(group\.endsAt\) > now/);
  assert.match(sessions, /const paging = usePagination\(rows\)/);
  const chat = read("components/WeekCard.tsx");
  assert.match(chat, /const typeLabel = weekCopy\(lang, "chatGroup"\)/);
  assert.match(chat, /<CategoryTag label=\{typeLabel\}/);
  assert.match(chat, /<GatherPhotoCard[\s\S]*?typeLabel=\{typeLabel\}/);
});

test("personal live-session countdown shows minutes and seconds only in the final hour", () => {
  const startsAt = "2026-12-11T10:30:00Z";
  const start = Date.parse(startsAt);
  assert.equal(gatheringCountdown(startsAt, start - 3_600_001), null);
  assert.equal(gatheringCountdown(startsAt, start - 3_600_000), "60:00");
  assert.equal(gatheringCountdown(startsAt, start - 1_385_000), "23:05");
  assert.equal(gatheringCountdown(startsAt, start - 100), "0:01");
  assert.equal(gatheringCountdown(startsAt, start), null);
  assert.equal(gatheringCountdown(startsAt, start + 100), null);
  assert.equal(gatheringCountdown("invalid", start), null);
  const read = (file) => readFileSync(new URL("../src/" + file, import.meta.url), "utf8");
  assert.match(read("components/PersonalGroups.tsx"), /<GatheringSessionCard[\s\S]*?showCountdown/);
  assert.match(read("components/GatherPhotoCard.tsx"), /<StatusBadge label=\{countdown\} icon="time-outline"/);
});
