import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Discover shows discussions as the same cards as Your people", () => {
  const discover = read("components/PublicDiscussions.tsx");
  assert.match(discover, /import \{ DiscussionCard \} from "\.\/Discussions";/);
  assert.match(discover, /<DiscussionCard/);
  // The old plain list (avatar, rule between rows) is gone.
  assert.doesNotMatch(discover, /borderBottomWidth/);
  assert.match(
    read("components/Discussions.tsx"),
    /export function DiscussionCard\(/,
  );
});

test("a reading plan says a verse can be tapped before the reading, not after it", () => {
  const pro = read("app/pro.tsx");
  const hint = pro.indexOf("{c.tapVerse}");
  const reading = pro.indexOf("<ScriptureText verses={reading}");
  assert.ok(hint > 0 && reading > hint);
});

test("on the Study tab the note sits under the scripture, and Add a note moves to it", () => {
  const pro = read("app/pro.tsx");
  const reading = pro.indexOf("<StudyReading\n");
  const note = pro.indexOf("<VerseNotes", reading);
  const end = pro.indexOf("{loading && <ActivityIndicator", reading);
  assert.ok(reading > 0 && note > reading && note < end);
  assert.match(pro.slice(note, end), /focusKey=\{noteFocus\}/);
  assert.match(
    pro.slice(note, end),
    /onClose=\{\(\) => setNoteOpen\(false\)\}/,
  );
});

test("the notes shared in a reading plan are named for what they are", () => {
  const source = read("lib/study-collaboration-copy.ts");
  assert.match(source, /shared: "Notes with your reading partners"/);
  assert.match(source, /share: "Share my note"/);
  assert.doesNotMatch(source, /shared: "Shared notes"/);
  assert.match(
    read("components/PlanSharedNotes.tsx"),
    /title=\{w\.readingTogether\}/,
  );
});
