import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
const require = createRequire(import.meta.url);
const ts = require("typescript"), mod = { exports: {} };
const source = readFileSync(new URL("../src/lib/gathering-list.ts", import.meta.url), "utf8");
runInNewContext(ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText, { module: mod, exports: mod.exports });
const { featuredGatherings, nextSessionPerSeries } = mod.exports;
test("recurring gatherings show the next occurrence once without merging unrelated gatherings", () => {
  const sessions = [
    { id: "b", series_id: "weekly", starts_at: "2026-12-18T10:00:00Z" },
    { id: "a", series_id: "weekly", starts_at: "2026-12-11T10:00:00Z" },
    { id: "other", series_id: null, starts_at: "2026-12-12T10:00:00Z" },
  ];
  assert.deepEqual(Array.from(nextSessionPerSeries(sessions), item => item.id), ["a", "other"]);
  assert.deepEqual(Array.from(nextSessionPerSeries([sessions[0]]), item => item.id), ["b"]);
});

test("featured sessions prioritize live rooms and keep the next reservable occurrence", () => {
  const session = (id, day, { series_id = null, status = "published", reserved = false } = {}) => ({
    id,
    series_id,
    status,
    reserved,
    starts_at: `2026-12-${day}T10:00:00Z`,
    ends_at: `2026-12-${day}T11:00:00Z`,
  });
  const live = session("live", "11", { series_id: "fridays" });
  const reserved = session("booked", "12", { series_id: "saturdays", reserved: true });
  const upcoming = session("one-off", "13");
  const sessions = [
    session("later", "19", { series_id: "saturdays" }),
    session("next-friday", "18", { series_id: "fridays" }),
    session("draft", "12", { status: "draft" }),
    session("finished", "10"),
    reserved,
    upcoming,
    live,
  ];
  const cards = featuredGatherings(sessions, Date.parse("2026-12-11T10:30:00Z"));
  assert.deepEqual(Array.from(cards), [live, reserved, upcoming]);
  assert.deepEqual(
    Array.from(featuredGatherings(sessions, Date.parse("2026-12-11T11:00:00Z")), item => item.id),
    ["booked", "one-off", "next-friday"],
  );
});
