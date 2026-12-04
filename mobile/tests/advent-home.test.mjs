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
const load = (file, deps = {}) => {
  const module = { exports: {} };
  runInNewContext(ts.transpileModule(read(file), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { module, exports: module.exports, require: (id) => deps[id] ?? {} });
  return module.exports;
};

test("Western Advent weeks only: Orthodox churches keep the Nativity Fast, and nothing shows after Christmas Eve", () => {
  const calendar = load("src/lib/church-calendar.ts");
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-11-29T12:00:00")), 1);
  assert.equal(calendar.adventWeekFor({ tradition: "catholic" }, new Date("2026-12-15T12:00:00")), 3);
  assert.equal(calendar.adventWeekFor({ tradition: "orthodox" }, new Date("2026-12-15T12:00:00")), 0);
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-12-25T12:00:00")), 0);
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-11-28T12:00:00")), 0);
});

test("the Advent line on Home carries the wreath with this week's candles; Orthodox readers get the tree", () => {
  const card = read("src/components/AdventCard.tsx");
  assert.match(card, /const week = orthodox \? 0 : adventWeekFor\(profile, now\);/);
  assert.match(card, /week > 0 \? \(\s*<AdventWreath week=\{week\} rose=\{adventFraming\(profile\) === "catholic" && week >= 3\} width=\{slim \? 44 : 64\} \/>/);
  assert.doesNotMatch(card, /name="flame"/);
  // Home itself is unchanged: the line sits above the prompt, nothing is added
  // near the people count or the notice.
  const home = read("src/app/(tabs)/index.tsx");
  // The line sits above the prompt, inside HomeToday (which may add the group line).
  assert.match(home, /<HomeToday onOpen=\{\(\) => setInvitation\(false\)\} \/>/);
  assert.match(read("src/components/HomeToday.tsx"), /<AdventCard onOpen=\{onOpen\} \/>/);
  assert.doesNotMatch(home, /AdventBanner|SeasonLights/);
  assert.match(home, /<HomeNotice visible=\{focused && !entrance && !touring\} \/>/);
  const wreath = read("src/components/AdventWreath.tsx");
  assert.match(wreath, /still=\{reduced !== false\}/);
  assert.match(wreath, /WICKS\.slice\(0, Math\.max\(0, Math\.min\(4, week\)\)\)/);
  for (const name of ["advent-wreath-violet", "advent-wreath-rose"]) {
    assert.ok(existsSync(root + `assets/season/${name}.png`), name);
    assert.ok(existsSync(root + `assets/season/svg/${name}.svg`), name + " source");
  }
});
