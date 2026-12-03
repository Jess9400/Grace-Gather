import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("the note editor keeps formatting and Save on one row under the writing", () => {
  const notes = read("components/VerseNotes.tsx");
  const field = notes.indexOf("<TextInput");
  const toolbar = notes.indexOf("<View style={s.toolbar}>");
  assert.ok(field > 0 && toolbar > field, "toolbar follows the text field");
  const row = notes.slice(toolbar, notes.indexOf("{saved && <Body small>"));
  assert.match(row, /styles\.map\(/);
  assert.match(row, /title=\{c\.save\}/);
  // No "Your notes" label above the reference; the field keeps it for screen readers.
  assert.doesNotMatch(notes, /<Text style=\{s\.eyebrow\}>/);
  assert.match(notes, /accessibilityLabel=\{c\.notes\}/);
});

test("the formatting hint appears only when a style is tapped with nothing selected", () => {
  const notes = read("components/VerseNotes.tsx");
  assert.match(
    notes,
    /\{hint && <Text style=\{s\.caption\}>\{n\.selectText\}<\/Text>\}/,
  );
  assert.match(notes, /setHint\(!chosen\);/);
});

test("deleting a note takes two taps: the bin, then Delete note", () => {
  const notes = read("components/VerseNotes.tsx");
  assert.match(notes, /name="trash-outline"/);
  assert.match(notes, /onPress=\{\(\) => setRemoveOpen\(!removeOpen\)\}/);
  assert.match(
    notes,
    /\{removeOpen && !!savedBody && !preview && \(\s*<Button[\s\S]{0,160}onPress=\{\(\) => void save\(true\)\}/,
  );
});

test("in a devotional the note is its own page under the reading card", () => {
  const devotional = read("components/DailyDevotional.tsx");
  const stageEnd = devotional.indexOf("</DevotionalStage>");
  const note = devotional.indexOf("<VerseNotes");
  assert.ok(stageEnd > 0 && note > stageEnd);
  assert.match(
    devotional,
    /\{step === 1 && selected && verse && \(\s*<VerseNotes/,
  );
});
