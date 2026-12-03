import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const json = (file) => JSON.parse(read(file));
const pro = read("src/app/pro.tsx");
const panel = read("src/components/ChapterStudyPanel.tsx");
const languages = ["en", "pt", "es", "ru"];

test("Add a note writes under the scripture and asks for the cursor there", () => {
  // No separate note sheet: the note stays with the passage it is about.
  assert.doesNotMatch(pro, /visible=\{noteOpen/);
  assert.match(
    pro,
    /<VerseNotes[\s\S]{0,260}collapsed=\{noteOpen !== true\}[\s\S]{0,180}focusKey=\{noteFocus\}/,
  );
  assert.match(
    pro,
    /setNoteOpen\(true\);\s*setNoteFocus\(\(value\) => value \+ 1\);/,
  );
  const notes = read("src/components/VerseNotes.tsx");
  // The focused field is what scrolls a long chapter's note into view.
  assert.match(notes, /focused\.current === focusKey\) return;/);
  assert.match(notes, /field\?\.focus\(\);/);
  // A request made for an earlier passage does not open the keyboard later.
  assert.match(notes, /const focused = useRef\(focusKey\);/);
});

test("My study notebook sits with the tools at the top of the Study tab", () => {
  const grid = pro.slice(pro.indexOf("<View style={s.toolGrid}>"));
  const tools = grid.slice(0, grid.indexOf("<StudyReading"));
  assert.match(
    tools,
    /onPress=\{\(\) => setNotebook\(true\)\}[\s\S]{0,400}\{n\.myNotes\}/,
  );
  // One entry only: the old link under the scripture is gone.
  const below = grid.slice(
    grid.indexOf("<StudyReading"),
    grid.indexOf("{progressError"),
  );
  assert.doesNotMatch(below, /setNotebook\(true\)/);
});

test("a whole chapter with nothing to read says so plainly and offers a question", () => {
  assert.doesNotMatch(panel, /editionAlignment/);
  assert.match(panel, /\(!ref \|\| rows\?\.length === 0\)/);
  assert.match(panel, /c\.emptyChapter\.replace\("\{verse\}", c\.verse\)/);
  assert.match(panel, /title=\{c\.askChapter\}/);
  assert.match(
    pro,
    /onAsk=\{\(\) => \{\s*setTool\(null\);\s*setAskAI\(true\);/,
  );
  const copy = json("src/lib/chapter-study-copy.json");
  for (const language of languages) {
    assert.equal(copy[language].editionAlignment, undefined);
    assert.match(copy[language].emptyChapter, /\{verse\}/);
    assert.ok(copy[language].askChapter.trim());
    assert.deepEqual(
      Object.keys(copy[language]).sort(),
      Object.keys(copy.en).sort(),
    );
  }
});

test("the Parallel reading sheet says what it is, and when a passage is not matched", () => {
  const copy = json("src/lib/original-study-copy.json");
  // The tool keeps its name; the sheet explains it instead.
  assert.equal(copy.en.title, "Parallel reading");
  for (const language of languages) {
    assert.ok(copy[language].intro.trim());
    assert.ok(copy[language].unmatched.trim());
  }
  assert.match(pro, /originalCopy\[profile\.language\]\.intro/);
  assert.match(
    read("src/components/OriginalScripture.tsx"),
    /verse && !mapped && <Body small>\{c\.unmatched\}/,
  );
});
