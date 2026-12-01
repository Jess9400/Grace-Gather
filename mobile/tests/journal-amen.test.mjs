import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");

test("a journal conversation ends with Amen, a short goodbye, then Home", () => {
  const page = read("src/components/JournalConversation.tsx");
  const copy = read("src/lib/journal-chat-copy.ts");
  assert.match(copy, /"Amen · close my journal"/);
  assert.match(copy, /"Аминь · закрыть дневник"/);
  assert.match(copy, /"Your words are kept\. Go in peace\."/);
  // Under the message box, hidden while a message is typed but not sent.
  assert.ok(page.indexOf('chatCopy(lang, "amen")') > page.indexOf('chatCopy(lang, "label")'));
  assert.match(page, /!text\.trim\(\) &&\s*!busy &&/);
  // Home the way the top bar's Home button goes there.
  assert.match(page, /setTimeout\(\(\) => router\.navigate\("\/\(tabs\)"\), 1600\)/);
  // A tap right after typing still lands: the layout waits a moment after the box is left.
  assert.match(page, /onBlur=\{\(\) => setTimeout\(\(\) => setFocused\(false\), 250\)\}/);
  // One way to finish: the old "Did this help?" box is gone.
  assert.doesNotMatch(page, /chatCopy\(lang, "helped"\)/);
  assert.doesNotMatch(copy, /Did this help\?/);
});
