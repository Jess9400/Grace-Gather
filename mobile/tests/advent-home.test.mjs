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

test("the countdown counts the days to Christmas in the person's own calendar day", () => {
  const banner = load("src/components/AdventBanner.tsx", { "react/jsx-runtime": { jsx: () => null, jsxs: () => null }, "react-native": { StyleSheet: { create: (x) => x } } });
  assert.equal(banner.daysToChristmas(new Date("2026-11-29T07:00:00")), 26);
  assert.equal(banner.daysToChristmas(new Date("2026-12-15T23:30:00")), 10);
  assert.equal(banner.daysToChristmas(new Date("2026-12-24T09:00:00")), 1);
  const source = read("src/components/AdventBanner.tsx");
  for (const words of ["days to Christmas", "dias para o Natal", "días para Navidad", "До Рождества", "Christmas Eve", "Véspera de Natal"])
    assert.ok(source.includes(words), words);
  assert.match(source, /if \(week < 1\) return null;/);
});

test("Western Advent weeks only: Orthodox churches keep the Nativity Fast, and nothing shows after Christmas Eve", () => {
  const calendar = load("src/lib/church-calendar.ts");
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-11-29T12:00:00")), 1);
  assert.equal(calendar.adventWeekFor({ tradition: "catholic" }, new Date("2026-12-15T12:00:00")), 3);
  assert.equal(calendar.adventWeekFor({ tradition: "orthodox" }, new Date("2026-12-15T12:00:00")), 0);
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-12-25T12:00:00")), 0);
  assert.equal(calendar.adventWeekFor({ tradition: "protestant" }, new Date("2026-11-28T12:00:00")), 0);
});

test("Home shows the wreath under the church controls and gentle light that respects Reduce Motion", () => {
  const home = read("src/app/(tabs)/index.tsx");
  // The church controls, the people count and the notice keep their places:
  // the wreath comes after all of them, and steps aside while a notice shows.
  assert.ok(home.indexOf("<View style={s.tools}>") < home.indexOf("<AdventBanner"), "the controls stay where they were");
  assert.ok(home.indexOf("s.presence") < home.indexOf("<AdventBanner"), "the people count stays where it was");
  assert.ok(home.indexOf("<HomeNotice") < home.indexOf("<AdventBanner"), "the notice stays where it was");
  assert.match(home, /onShownChange=\{setNoticeShown\}/);
  assert.match(home, /\{!noticeShown && \(\s*<View style=\{s\.season\}>/);
  // The notice only reports when it shows; what it shows and when is unchanged.
  const notice = read("src/components/HomeNotice.tsx");
  assert.match(notice, /onShownChange\?: \(shown: boolean\) => void;/);
  assert.match(notice, /const SHOWN_MS = 6000;/);
  assert.match(home, /rose=\{adventFraming\(profile\) === "catholic"\}/);
  assert.match(home, /if \(adventToday\(profile\.language\)\) router\.push\("\/advent"\);\s*else setAboutAdvent\(true\);/);
  assert.match(home, /<SeasonLights active=\{week > 0 && focused && !entrance && !walkTo\} \/>/);
  assert.match(read("src/components/SeasonLights.tsx"), /if \(!active \|\| reduced !== false\) return null;/);
  const wreath = read("src/components/AdventWreath.tsx");
  assert.match(wreath, /still=\{reduced !== false\}/);
  assert.match(wreath, /WICKS\.slice\(0, Math\.max\(0, Math\.min\(4, week\)\)\)/);
  for (const name of ["advent-wreath-violet", "advent-wreath-rose"]) {
    assert.ok(existsSync(root + `assets/season/${name}.png`), name);
    assert.ok(existsSync(root + `assets/season/svg/${name}.svg`), name + " source");
  }
});
