import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (file) => readFileSync(root + file, "utf8");

test("only the verse is ever shared, never what the person wrote", () => {
  const entry = read("src/app/entry/[id].tsx");
  assert.match(entry, /<ShareVerse verse=\{verse\} language=\{lang\} \/>/);
  const card = read("src/components/ShareVerse.tsx");
  assert.doesNotMatch(card, /entry|draft|reflection|journal/i);
  assert.match(card, /type ShareableVerse = \{ text: string; reference: string; editionName: string \}/);
  // The card is shown before anything is shared.
  assert.match(card, /<Modal transparent visible=\{open\}/);
});

test("phones share a picture; the web build shares text without the picture library", () => {
  assert.match(read("src/lib/share-image.native.ts"), /captureRef[\s\S]*width: 1080,\s*height: 1350/);
  const web = read("src/lib/share-image.ts");
  assert.match(web, /canShareImage = false/);
  assert.doesNotMatch(web, /view-shot/);
  const pkg = JSON.parse(read("package.json"));
  // The version Expo 58 lists for this library.
  assert.equal(pkg.dependencies["react-native-view-shot"], "6.1.1");
});

test("Bíblia Livre's CC BY 4.0 credit travels with its text; the brand mark is the shared one", () => {
  const card = read("src/components/ShareVerse.tsx");
  assert.match(card, /Bíblia Livre \(BLIVRE\) © Diego Santos, Mario Sérgio, Marco Teles · CC BY 4\.0/);
  assert.match(card, /<BrandMark size=\{30\} \/>/);
  assert.match(read("src/lib/analytics.ts"), /"verse_shared"/);
});
