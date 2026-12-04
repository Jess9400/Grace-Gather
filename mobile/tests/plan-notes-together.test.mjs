import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
function load(path) {
  const module = { exports: {} };
  runInNewContext(
    ts.transpileModule(read(path), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    { module, exports: module.exports },
  );
  return module.exports;
}
const { planNotesCopy, readerNames } = load("lib/plan-notes-copy.ts");
const notes = read("components/PlanNotes.tsx");

test("the note box names who will read the note, in each language", () => {
  assert.equal(readerNames(["Jessica"], "en"), "Jessica");
  assert.equal(readerNames(["Jessica", "Jay"], "en"), "Jessica and Jay");
  assert.equal(
    readerNames(["Jessica", "Jay", "Anna"], "en"),
    "Jessica, Jay and Anna",
  );
  assert.equal(readerNames(["Jessica", "Jay"], "pt"), "Jessica e Jay");
  assert.equal(readerNames(["Jessica", "Jay"], "es"), "Jessica y Jay");
  assert.equal(readerNames(["Jessica", "Jay"], "ru"), "Jessica и Jay");
  // The same person in two shared readings is named once.
  assert.equal(readerNames(["Jessica", " Jessica "], "en"), "Jessica");
  for (const language of ["en", "pt", "es", "ru"]) {
    const c = planNotesCopy(language);
    assert.match(c.sharedWith, /\{names\}/);
    for (const key of [
      "onlyYou",
      "onThisReading",
      "readingPartners",
      "readWithFriend",
      "error",
    ])
      assert.ok(c[key].length > 3, `${language}.${key}`);
  }
});

test("a plan read with friends shares a new note when it is saved", () => {
  // Only accepted readers of this plan count as partners.
  assert.match(notes, /invite\.plan === plan && invite\.status === "accepted"/);
  // Saving sends the note to every partner when the switch is on.
  assert.match(notes, /void apply\(on\);/);
  assert.match(notes, /studyNotebook\("share", \{/);
  // Turning the switch off takes the reader's own shared copy back.
  assert.match(notes, /studyNotebook\("unshare", \{/);
});

test("a note written before stays private until its switch is turned on", () => {
  // A new note defaults to shared; a saved one keeps the state it has.
  assert.match(
    notes,
    /const on = choice \?\? \(saved \? mine\.length > 0 : true\);/,
  );
  // Nothing is shared when the screen merely opens.
  const effect = notes.slice(
    notes.indexOf("useEffect(() => {"),
    notes.indexOf("const mine ="),
  );
  assert.doesNotMatch(effect, /share/);
});

test("reading alone keeps the lock and offers to read with a friend", () => {
  assert.match(notes, /const together = ready && partners\.length > 0;/);
  assert.match(notes, /audience=\{\s*together\s*\?/);
  assert.match(
    notes,
    /title=\{together \? c\.readingPartners : c\.readWithFriend\}/,
  );
  const editor = read("components/VerseNotes.tsx");
  // With no audience the note box shows the usual lock.
  assert.match(editor, /\{!audience && \(\s*<Pressable[\s\S]{0,200}n\.private/);
  assert.match(editor, /onValueChange=\{audience\.onChange\}/);
  assert.match(editor, /\{\.\.\.switchColors\}/);
});

test("partners' notes shown are the ones for this reading, each day on its own", () => {
  assert.match(notes, /filter\(\(row\) => row\.verse === verse\)/);
  assert.match(
    read("app/pro.tsx"),
    /<PlanNotes\s+key=\{`\$\{detail\}:\$\{reading\[0\]\.id\}`\}/,
  );
});
