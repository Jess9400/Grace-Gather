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

test("the study notebook keeps the approved continuous cream page, tags and dividers", () => {
  const source = read("components/StudyNotebook.tsx");
  // A single paper surface wraps the notebook; entries are not separate cards.
  assert.match(source, /const Surface = overview \? LetterSurface : Fragment/);
  assert.match(source, /<Surface>/);
  assert.match(source, /style=\{s\.noteBox\}/);
  assert.match(source, /backgroundColor: letter\.paper/);
  assert.match(source, /note\.kind === "devotional"\s*\? nc\.devotional/);
  assert.match(source, /nc\.plan.*context\(note\)/);
  assert.match(source, /noteTimestamp\(note\.updated_at, language\)/);
  assert.match(source, /accessibilityLabel=\{nc\.export\}/);
  assert.match(source, /animationType=\{reduced \? "none" : "fade"\}/);
});
