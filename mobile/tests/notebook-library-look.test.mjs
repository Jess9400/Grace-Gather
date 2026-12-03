import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
const copy = JSON.parse(read("lib/original-study-copy.json"));

test("the devotional library shows each day as a card with its four steps and a read count", () => {
  const source = read("components/DailyDevotional.tsx");
  assert.match(source, /c\.readOf/);
  assert.match(source, /style=\{s\.leaf\}/);
  assert.match(
    source,
    /\[0, 1, 2, 3\]\.map\(\(index\) => \(\s*<View\s+key=\{index\}\s+style=\{\[\s*s\.step,/,
  );
  // Today's card is marked, and a finished day shows a tick.
  assert.match(source, /entry\.id === today\?\.id && s\.entryToday/);
  assert.match(source, /s\.entryDone/);
  for (const language of ["en", "pt", "es", "ru"]) {
    assert.match(copy[language].readOf, /\{read\}/);
    assert.match(copy[language].readOf, /\{total\}/);
  }
});

test("the study notebook is a sheet of cream pages with named Private and Export buttons", () => {
  const source = read("components/StudyNotebook.tsx");
  // Each note keeps the cream letter surface; the sheet itself is Candlelight.
  assert.match(source, /<LetterSurface\s+key=/);
  assert.match(source, /backgroundColor: letter\.paper/);
  assert.match(source, /backgroundColor: colors\.paper/);
  assert.match(source, /<Text style=\{s\.chipText\}>\{nc\.private\}<\/Text>/);
  assert.match(source, /<Text style=\{s\.chipText\}>\{nc\.export\}<\/Text>/);
  assert.match(source, /animationType=\{reduced \? "none" : "slide"\}/);
});
