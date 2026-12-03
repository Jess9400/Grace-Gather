import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) =>
  readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
const json = (file) => JSON.parse(read(file));
const pro = read("src/app/pro.tsx");
const panel = read("src/components/ChapterStudyPanel.tsx");
const languages = ["en", "pt", "es", "ru"];

test("Add a note opens the note in its own sheet, not below the scripture", () => {
  const sheet = pro.slice(pro.indexOf("visible={noteOpen"));
  assert.match(
    sheet.slice(0, sheet.indexOf("</Modal>")),
    /<KeyboardLift>[\s\S]*<SheetScroll[\s\S]*<VerseNotes/,
  );
  // Under the scripture only a note that is already saved is shown.
  assert.match(pro, /\{!noteOpen && \(\s*<VerseNotes[\s\S]*?collapsed\n/);
  assert.doesNotMatch(pro, /collapsed=\{!noteOpen\}/);
});

test("a tap outside the note sheet cannot throw away a note being written", () => {
  const sheet = pro.slice(pro.indexOf("visible={noteOpen"));
  const shade = sheet.slice(0, sheet.indexOf("<View style={s.sheet}>"));
  assert.match(shade, /onPress=\{Keyboard\.dismiss\}/);
  assert.doesNotMatch(shade, /onPress=\{\(\) => setNoteOpen\(false\)\}/);
});

test("My study notebook is a card with a title and a line about what is inside", () => {
  assert.match(
    pro,
    /s\.notebookCard[\s\S]{0,600}\{n\.myNotes\}[\s\S]{0,120}\{n\.noteSearchHint\}/,
  );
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

test("the original-text sheet says what it is, and when a passage is not matched", () => {
  const copy = json("src/lib/original-study-copy.json");
  assert.equal(copy.en.title, "Original text");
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
