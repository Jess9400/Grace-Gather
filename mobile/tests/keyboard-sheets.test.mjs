import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("../", import.meta.url).pathname;
const read = (file) => readFileSync(join(root, file), "utf8");
const walk = (dir) =>
  readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? walk(join(dir, entry.name))
      : entry.name.endsWith(".tsx")
        ? [join(dir, entry.name)]
        : [],
  );
// Components that put a text field on screen.
const typing = /<TextInput\b|<Field\b|<VerseNotes\b|<StepBibleSearch\b|<SharedNoteThread\b|<SignInForm\b/;

test("every pop-up sheet with a text field rises above the iPhone keyboard", () => {
  const sheets = walk("src").filter((file) => {
    const text = read(file);
    return /<Modal\b/.test(text) && typing.test(text);
  });
  // Read Together embeds private comment fields; note editing stays in the notebook.
  assert.ok(sheets.length >= 7, sheets.join(", "));
  for (const file of sheets) {
    const text = read(file);
    assert.equal(
      (text.match(/<Modal\b/g) ?? []).length,
      (text.match(/<KeyboardLift>/g) ?? []).length,
      `${file}: each <Modal> wraps its sheet in <KeyboardLift>`,
    );
    // Inside each sheet, vertical scrolling uses <SheetScroll>.
    for (const sheet of text.split(/<Modal\b/).slice(1).map((part) => part.split("</Modal>")[0]))
      for (const tag of sheet.match(/<ScrollView\b[\s\S]*?>/g) ?? [])
        assert.match(tag, /horizontal/, `${file}: ${tag.slice(0, 60)}`);
  }
});

test("a field only scrolls the area it is in, and only as far as needed", () => {
  const reveal = read("src/lib/keyboard-reveal.ts");
  // measureLayout against this scroll area's content fails for a field that
  // lives elsewhere (a sheet over the page), so the page behind stays still.
  assert.match(reveal, /input\.measureLayout\(\s*content,/);
  assert.match(reveal, /if \(to > from \+ 2\) view\.scrollTo/);
  const sheet = read("src/components/KeyboardSheet.tsx");
  assert.match(sheet, /<KeyboardAvoidingView behavior="padding"/);
  assert.match(sheet, /useSheetKeyboardReveal\(own\)/);
});
