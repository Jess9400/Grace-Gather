import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const load = (file) => {
  const module = { exports: {} };
  runInNewContext(
    ts.transpileModule(
      readFileSync(new URL(`../${file}`, import.meta.url), "utf8"),
      { compilerOptions: { module: ts.ModuleKind.CommonJS } },
    ).outputText,
    { module, exports: module.exports, Intl, Date, Number },
  );
  return module.exports;
};
const { friendlyDate, monthName } = load("src/lib/friendly-date.ts");
const words = { today: "Today", yesterday: "Yesterday" };
const now = new Date(2026, 10, 30, 9, 0); // Monday 30 November 2026

test("dates in lists read Today, Yesterday or a short local date", () => {
  assert.equal(friendlyDate("2026-11-30", "en", words, now), "Today");
  assert.equal(friendlyDate("2026-11-29", "en", words, now), "Yesterday");
  assert.equal(friendlyDate("2026-11-28", "en-GB", words, now), "Sat 28 Nov");
  assert.equal(
    friendlyDate(new Date(2026, 10, 30, 7).toISOString(), "en", words, now),
    "Today",
  );
  assert.match(friendlyDate("2025-12-24", "en", words, now), /2025/);
  assert.equal(friendlyDate("not a date", "en", words, now), "not a date");
});

test("month chips name the month instead of 2026-11", () => {
  assert.equal(monthName("2026-11", "en"), "November 2026");
  assert.match(monthName("2026-11", "ru"), /ноябр/i);
  assert.equal(monthName("", "en"), "");
});

test("Pro copy has the same keys in every language", () => {
  for (const file of [
    "src/lib/pro-study-preview.json",
    "src/lib/study-workspace-copy.json",
    "src/lib/original-study-copy.json",
  ]) {
    const copy = JSON.parse(
      readFileSync(new URL(`../${file}`, import.meta.url), "utf8"),
    );
    const english = Object.keys(copy.en).sort();
    for (const language of ["pt", "es", "ru"]) {
      assert.deepEqual(Object.keys(copy[language]).sort(), english, file);
      for (const [key, value] of Object.entries(copy[language]))
        if (typeof value === "string")
          assert.ok(value.trim(), `${file} ${language}.${key} is empty`);
    }
  }
});
