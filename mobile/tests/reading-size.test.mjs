import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("the Bible reader has a remembered text size that scales scripture everywhere it is read", () => {
  const size = read("src/lib/reading-size.ts");
  assert.match(size, /\{ scale: 0\.85, label: "Small" \},\s*\{ scale: 1, label: "Medium" \},\s*\{ scale: 1\.2, label: "Large" \}/);
  assert.match(size, /let index = 1;/, "medium until the person chooses");
  assert.match(size, /setItem\(KEY, String\(index\)\)/);
  const bible = read("src/app/(tabs)/bible.tsx");
  assert.match(bible, /accessibilityLabel=\{tr\("Text size"\)\}\s*accessibilityValue=\{\{ text: tr\(size\.label\) \}\}\s*onPress=\{nextReadingSize\}/);
  assert.match(bible, /fontSize: 30 \* size\.scale, lineHeight: 47 \* size\.scale/);
  assert.match(read("src/components/VerseStudy.tsx"), /fontSize: 27 \* size\.scale, lineHeight: 41 \* size\.scale/);
  assert.match(read("src/components/ChapterWindow.tsx"), /fontSize: 19 \* size\.scale, lineHeight: 32 \* size\.scale/);
  const words = JSON.parse(read("src/lib/interface-translations.json"));
  for (const key of ["Text size", "Small", "Medium", "Large"]) for (const lang of ["pt", "es", "ru"]) assert.ok(words[key]?.[lang], `${key} ${lang}`);
});
