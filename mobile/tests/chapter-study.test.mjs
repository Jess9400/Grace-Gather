import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const root = fileURLToPath(new URL("../../", import.meta.url));
const require = createRequire(import.meta.url);
const ts = require("../node_modules/typescript");
const cache = new Map();
function load(path) {
  if (!extname(path)) path += existsSync(path + ".ts") ? ".ts" : ".json";
  if (cache.has(path)) return cache.get(path).exports;
  const module = { exports: {} };
  cache.set(path, module);
  const source = readFileSync(path, "utf8");
  if (path.endsWith(".json")) module.exports = JSON.parse(source);
  else
    runInNewContext(
      ts.transpileModule(source, {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
      {
        module,
        exports: module.exports,
        require: (name) =>
          name === "react-native"
            ? { Platform: { OS: "web" } }
            : load(resolve(dirname(path), name)),
        fetch: () => {
          throw Error("unexpected network request");
        },
      },
      { filename: path },
    );
  return module.exports;
}
const reader = load(resolve(root, "mobile/src/lib/bible.ts"));
await Promise.all(
  ["web", "dra", "brenton", "blivre", "rv1909", "synodal"].map((id) =>
    reader.ensureCollection(id),
  ),
);
const { studyChapter, chapterNoteVerse, alignedChapter, chapterStudyContext } =
  load(resolve(root, "mobile/src/lib/chapter-study.ts"));
const { selectChapterStudyReferences, selectOpenStudyNotes } = load(
  resolve(root, "mobile/src/lib/open-study-notes.ts"),
);
const { chapterStudyContent } = load(
  resolve(root, "mobile/src/lib/chapter-study-content.ts"),
);
const { studyMessages } = load(
  resolve(root, "mobile/src/lib/study-messages.ts"),
);
const plain = (value) => JSON.parse(JSON.stringify(value));

test("chapter scope reads its complete edition and preserves separate note identities", () => {
  for (const edition of [
    "web",
    "dra",
    "brenton",
    "blivre",
    "rv1909",
    "synodal",
  ]) {
    const verse = reader.getReadingVerse(`${edition}:MRK.1.12`);
    const chapter = studyChapter(verse);
    assert.ok(chapter.verses.length >= 40);
    assert.equal(chapter.noteId, `chapter:${edition}:MRK.1`);
    assert.equal(chapterNoteVerse(chapter.noteId), `${edition}:MRK.1.1`);
    assert.ok(
      chapter.verses.every((v) => v.id.startsWith(`${edition}:MRK.1.`)),
    );
    assert.equal(
      chapter.verses.at(-1).text,
      reader.getReadingVerse(`${edition}:MRK.1.45`).text,
    );
  }
  assert.equal(studyChapter(null), null);
  assert.equal(chapterNoteVerse("web:MRK.1.1"), null);
  assert.equal(chapterNoteVerse("invalid"), null);
});

test("whole-chapter alignment cannot be inferred from a single thematic verse or a different Psalm number", () => {
  const chapter = studyChapter(reader.getReadingVerse("web:ROM.12.15"));
  assert.equal(alignedChapter(chapter.verses).lastVerse, 21);
  assert.equal(alignedChapter([chapter.verses[14]]), null);
  assert.equal(
    alignedChapter(studyChapter(reader.getReadingVerse("dra:PSA.22.1")).verses),
    null,
  );
  assert.equal(
    alignedChapter(
      studyChapter(reader.getReadingVerse("brenton:PSA.22.2")).verses,
      true,
    ),
    null,
  );
  assert.equal(
    alignedChapter(
      studyChapter(reader.getReadingVerse("dra:MRK.1.1")).verses,
      true,
    ).book,
    "MRK",
  );
  assert.equal(
    alignedChapter(
      studyChapter(reader.getReadingVerse("synodal:ACT.19.1")).verses,
    ),
    null,
  );
});

test("chapter commentary distinguishes an overview from references across the chapter", () => {
  const rows = [
    [1001, 1031, "Chapter", "Whole chapter", "biblica", "Professional"],
    [1001, 1001, "Opening", "Verse one only", "aquifer", "Professional"],
    [1015, 1020, "Middle", "Later passage", "aquifer", "Professional"],
    [1031, 1031, "Ending", "Final verse", "aquifer", "Professional"],
    [2001, 2005, "Other chapter", "Exclude", "aquifer", "Professional"],
    [1001, 1031, "Draft", "Unreviewed translation", "aquifer", "Community"],
  ];
  const selected = selectChapterStudyReferences(rows, 1, 31, "en");
  assert.deepEqual(plain(selected.map((row) => row.title)), [
    "Chapter",
    "Opening",
    "Middle",
    "Ending",
  ]);
  assert.deepEqual(plain(selected.map((row) => row.wholeChapter)), [
    true,
    false,
    false,
    false,
  ]);
  assert.equal(
    selectChapterStudyReferences(rows, 1, 31, "pt").find(
      (row) => row.title === "Draft",
    ).reviewLevel,
    "Community",
  );
  assert.equal(selectOpenStudyNotes(rows, 1, 15, "en").detail.title, "Middle");
});

test("real chapter references include later passages instead of recycling the opening verse", () => {
  for (const book of ["GEN", "MRK", "ROM"]) {
    const ch = book === "ROM" ? 12 : 1;
    const chapter = studyChapter(reader.getReadingVerse(`web:${book}.${ch}.1`));
    const rows = JSON.parse(
      readFileSync(
        resolve(root, `mobile/public/study-notes/v1/en/${book}.json`),
        "utf8",
      ),
    );
    const selected = selectChapterStudyReferences(
      rows,
      ch,
      Number(chapter.verses.at(-1).id.split(".").pop()),
      "en",
    );
    assert.ok(selected.length > 3, book);
    assert.ok(
      selected.some((row) => row.start > ch * 1000 + 1),
      book,
    );
    assert.ok(
      selected.every(
        (row) => row.start <= ch * 1000 + 1000 && row.end >= ch * 1000 + 1,
      ),
    );
  }
});

test("chapter theology retains the existing sourced teaching across the chapter in every language", () => {
  const chapter = studyChapter(reader.getReadingVerse("web:MAT.5.4"));
  for (const language of ["en", "pt", "es", "ru"]) {
    const notes = chapterStudyContent(chapter.verses, language);
    assert.ok(
      notes.some((row) => row.reference === "Matthew 5:4"),
      language,
    );
    assert.ok(
      notes.every((row) => row.sources.length && row.theology.length > 30),
      language,
    );
  }
});

test("Ask AI receives all numbered verses and chapter-wide instructions within the current request limits", () => {
  const chapter = studyChapter(reader.getReadingVerse("web:MRK.1.12"));
  const context = chapterStudyContext(chapter);
  assert.ok(context.includes("Mark 1:1"));
  assert.ok(context.includes("Mark 1:45"));
  assert.ok(context.includes(chapter.verses.at(-1).text));
  assert.ok(context.includes("Study the chapter as a whole"));
  const outgoing = studyMessages(context, "Explain how the themes develop", []);
  assert.ok(outgoing.every((row) => row.content.length <= 6000));
  assert.ok(outgoing.length <= 8);
  assert.ok(
    outgoing
      .map((row) => row.content)
      .join("")
      .includes(chapter.verses.at(-1).text),
  );
  const tooLarge = {
    ...chapter,
    verses: chapter.verses.map((v) => ({ ...v, text: v.text.repeat(20) })),
  };
  assert.throws(
    () => studyMessages(chapterStudyContext(tooLarge), "Explain", []),
    /passage_too_long/,
  );
});
