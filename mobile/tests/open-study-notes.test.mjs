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
const { sourceReference, selectOpenStudyNotes } = load(
  resolve(root, "mobile/src/lib/open-study-notes.ts"),
);
const { christianStudyFallback } = load(
  resolve(root, "mobile/src/lib/christian-study-fallback.ts"),
);
const asObject = (value) => value && JSON.parse(JSON.stringify(value));

test("missing Catholic and Orthodox studies offer matching Christian references in all interface languages", () => {
  for (const language of ["en", "pt", "es", "ru"]) {
    const rows = JSON.parse(
      readFileSync(
        resolve(root, `mobile/public/study-notes/v1/${language}/JHN.json`),
        "utf8",
      ),
    );
    for (const tradition of ["catholic", "orthodox"]) {
      const ref = sourceReference("brenton:JHN.3.16");
      const notes = selectOpenStudyNotes(
        rows,
        ref.chapter,
        ref.verse,
        language,
      );
      const offer = christianStudyFallback(
        tradition,
        language,
        false,
        !!(notes.detail || notes.overview),
      );
      assert.ok(offer?.message, `${tradition}/${language}`);
      assert.ok(offer?.view);
      assert.ok(offer?.notice);
      assert.notEqual(
        offer.message,
        christianStudyFallback(
          tradition === "catholic" ? "orthodox" : "catholic",
          language,
          false,
          true,
        ).message,
      );
    }
  }
});

test("the Christian reference offer never replaces existing study or promises unavailable content", () => {
  for (const tradition of ["catholic", "orthodox", "protestant"]) {
    for (const language of ["en", "pt", "es", "ru"]) {
      assert.equal(
        christianStudyFallback(tradition, language, true, true),
        null,
      );
      assert.equal(
        christianStudyFallback(tradition, language, false, false),
        null,
      );
    }
  }
  assert.equal(christianStudyFallback("protestant", "en", false, true), null);
  // A source with a different, unverified Psalm division remains unavailable.
  assert.equal(sourceReference("brenton:PSA.22.1"), null);
  assert.equal(
    christianStudyFallback(
      "orthodox",
      "en",
      false,
      !!sourceReference("brenton:PSA.22.1"),
    ),
    null,
  );
});

test("unavailable Bible editions are not mapped to study notes", () => {
  assert.equal(sourceReference("matos:GEN.1.1"), null);
});

test("the Orthodox English New Testament uses the World English Bible notes; its Old Testament does not", () => {
  const plain = (id) => JSON.parse(JSON.stringify(sourceReference(id)));
  assert.deepEqual(plain("brenton:MAT.5.3"), { book: "MAT", chapter: 5, verse: 3 });
  assert.deepEqual(plain("brenton:1JN.4.8"), { book: "1JN", chapter: 4, verse: 8 });
  assert.equal(sourceReference("brenton:LEV.19.2"), null);
});
test("Portuguese and Spanish references include their source's review status", () => {
  for (const lang of ["en", "pt", "es", "ru"]) {
    const rows = JSON.parse(
      readFileSync(
        resolve(root, `mobile/public/study-notes/v1/${lang}/JHN.json`),
        "utf8",
      ),
    );
    const found = selectOpenStudyNotes(rows, 3, 16, lang);
    assert.ok(found.detail, lang);
    if (lang === "pt" || lang === "es") {
      assert.equal(found.detail.reviewLevel, "None", lang);
      assert.ok(found.overview, lang);
    } else {
      assert.ok(rows.every((row) => row[5] === "Professional"), lang);
      assert.equal(found.overview, undefined, lang);
    }
    assert.equal(selectOpenStudyNotes(rows, 999, 999).detail, undefined);
  }
  const unreviewed = [[3001, 3021, "John 3", "text", "aquifer", "None"]];
  assert.equal(selectOpenStudyNotes(unreviewed, 3, 16).detail, undefined);
  assert.ok(selectOpenStudyNotes(unreviewed, 3, 16, "pt").detail);
  assert.ok(selectOpenStudyNotes(unreviewed, 3, 16, "es").detail);
  for (const lang of ["en", "pt", "es", "ru"]) {
    const dir = resolve(root, `mobile/public/study-notes/v1/${lang}`);
    for (const file of readdirSync(dir).filter((file) => file.endsWith(".json"))) {
      const rows = JSON.parse(readFileSync(resolve(dir, file), "utf8"));
      if (lang === "en" || lang === "ru")
        assert.ok(rows.every((row) => row[5] === "Professional"), `${lang}/${file}`);
    }
  }
});

test("Portuguese Genesis 1:4 can show passage context", () => {
  const ref = sourceReference("blivre:GEN.1.4");
  const rows = JSON.parse(readFileSync(resolve(root, "mobile/public/study-notes/v1/pt/GEN.json"), "utf8"));
  const found = selectOpenStudyNotes(rows, ref.chapter, ref.verse, "pt");
  assert.ok(found.detail || found.overview);
  assert.match((found.detail ?? found.overview).title, /1/);
});

test("the website loading screen uses the current church emblem", () => {
  const page = readFileSync(resolve(root, "mobile/public/index.html"), "utf8");
  const emblem = readFileSync(
    resolve(root, "mobile/assets/brand/emblem.svg"),
    "utf8",
  );
  assert.ok(page.includes(emblem.match(/<path d="[^"]+"/)[0]));
  assert.ok(!page.includes("M46.5 41V29h7v12z"));
});


test("whole chapter context rejects verse-only notes and prefers chapter over book", () => {
  const {selectChapterStudyNotes}=load(resolve(root,"mobile/src/lib/open-study-notes.ts"));
  const rows=[
    [1001,1010,"One verse","Wrong scope","aquifer","Professional"],
    [1001,1045,"Chapter one","Chapter context","aquifer","Professional"],
    [1001,16999,"Mark overview","Book context","aquifer","Professional"],
  ];
  assert.equal(selectChapterStudyNotes(rows,1,45,"en").detail.title,"Chapter one");
  assert.equal(selectChapterStudyNotes(rows,2,28,"en").detail.title,"Mark overview");
  assert.equal(selectChapterStudyNotes(rows.slice(0,1),1,45,"en").detail,undefined);
});
