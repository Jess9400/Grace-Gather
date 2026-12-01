import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import { reflectionIssue } from "../supabase/functions/_shared/journey-policy.js";

const require = createRequire(new URL("../mobile/package.json", import.meta.url));
const ts = require("typescript");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const module = { exports: {} };
runInNewContext(
  ts.transpileModule(read("mobile/src/lib/journal-fallback-reply.ts"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText,
  { module, exports: module.exports },
);
const { fallbackReply, FALLBACK_REPLIES } = module.exports;
const moods = ["grateful", "peaceful", "hopeful", "anxious", "lonely", "sad", "overwhelmed", "hopeless", "unsure"];

test("every feeling has warm words in every language, as plain as a personal reply", () => {
  assert.deepEqual(Object.keys(FALLBACK_REPLIES).sort(), [...moods].sort());
  for (const mood of moods)
    for (const language of ["en", "pt", "es", "ru"]) {
      const line = fallbackReply(language, mood, "anything");
      assert.ok(line && line.length <= 280, `${mood} ${language}`);
      // The same checks the server uses for a personal paragraph.
      assert.equal(reflectionIssue(line), undefined, `${mood} ${language}: ${line}`);
    }
});

test("no general words for someone being hurt, and a missing feeling reads as unsure", () => {
  assert.equal(fallbackReply("en", "anxious", "harm"), undefined);
  assert.equal(fallbackReply("ru", undefined, undefined), FALLBACK_REPLIES.unsure.ru);
});

test("the entry page always opens the reply with words, and the server retries a failed paragraph", () => {
  const page = read("mobile/src/app/entry/[id].tsx");
  assert.match(page, /displayResponse\?\.reflection \|\|\s*fallbackReply\(lang, entry\.mood, journalTheme\(entry\)\.id\)/);
  assert.match(page, /\{replyWords\}/);
  const server = read("supabase/functions/llm-journey/index.ts");
  assert.match(server, /reflectionLanguage\(input\.preferences\.language\)&&reflectionIssue\(choice\?\.reflection\)\)\{/);
  assert.doesNotMatch(server, /reflectionIssue\(choice\?\.reflection\)==='generic'/);
});
