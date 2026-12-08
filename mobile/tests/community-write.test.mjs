import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const read = (path) => readFileSync(root + path, "utf8");
const lib = read("src/lib/community-write.ts");

test("everything written for others asks for the AI check first", () => {
  const places = {
    "src/app/week.tsx": /if \(!\(await mayWrite\(profile\.language\)\)\) \{[\s\S]{0,160}setNotice\(WRITE_WORDS\[profile\.language\]\.declined\);\s+return;\s+\}\s+if \(!alive\.current\) return;\s+setDraft\(""\)/,
    "src/lib/discussion-state.tsx": /\(action\.type === "topic" \|\| action\.type === "reply"\) && !\(await mayWrite\(language\)\)/,
    "src/components/PrayerPage.tsx": /if \(!\(await mayWrite\(profile\.language\)\)\) return;\s+if \(\s+await act\("create"/,
    "src/app/testimonies/edit.tsx": /if \(publish && !\(await mayWrite\(profile\.language\)\)\) return;/,
    "src/app/giving.tsx": /if \(!\(await mayWrite\(profile\.language\)\)\) return;/,
    "src/app/story/[id].tsx": /if \(!\(await mayWrite\(profile\.language\)\)\) return;\s+const \{ client \} = await requireUser\(\);\s+const r = await client\.rpc\("post_comment"/,
  };
  for (const [path, pattern] of Object.entries(places)) assert.match(read(path), pattern, path);
});

test("the question says what Not now means, in every language", () => {
  for (const language of ["en", "pt", "es", "ru"]) {
    const block = lib.slice(lib.indexOf(`  ${language}: {`), lib.indexOf("  },", lib.indexOf(`  ${language}: {`)));
    for (const key of ["title", "body", "without", "card", "declined", "agree", "later", "failed"])
      assert.match(block, new RegExp(`\\n    ${key}: "[^"]{4,}"`), `${language}.${key}`);
    assert.match(block, /Alibaba Cloud/, "names where the text goes");
  }
  assert.match(lib, /you can't send messages in groups or post in discussions, prayers and stories/);
  assert.match(lib, /You can change this any time in Preferences/);
  assert.doesNotMatch(lib, /gentle|gentil/i);
});

test("only a yes is remembered; a no is asked again; trouble never blocks writing", () => {
  assert.match(lib, /if \(agreed === user\) return true;/);
  assert.match(lib, /if \(!\(await ask\(language\)\)\) return false;/);
  assert.match(lib, /set_ai_community_permission", \{ p_allowed: true, p_expected_user: user \}/);
  assert.match(lib, /if \(current\.error\) return true;/);
  assert.match(lib, /\} catch \{\s+return true;/);
  // Turning the permission off in Preferences is noticed at the next write.
  const card = read("src/components/CommunityAIPermission.tsx");
  assert.match(card, /forgetWriteChoice\(\);\s+setAllowed\(next\);/);
  assert.match(card, /WRITE_WORDS\[language\]\.card/);
});

test("on the web the question is a dialog in the page, not the browser's confirm box", () => {
  assert.match(lib, /if \(Platform\.OS === "web" && pageDialog\) return pageDialog\(language\);/);
  const host = read("src/components/WriteAskHost.tsx");
  assert.match(host, /registerWriteAsk\(\(language\) => new Promise<boolean>/);
  assert.match(host, /<Button title=\{t\.agree\} onPress=\{\(\) => answer\(true\)\} \/>/);
  assert.match(host, /onClose=\{\(\) => answer\(false\)\}/);
  assert.match(read("src/app/_layout.tsx"), /\{Platform\.OS === "web" && <WriteAskHost \/>\}/);
});

test("a discussion post or reply shows as soon as it is saved; the safety check runs behind it", () => {
  const state = read("src/lib/discussion-state.tsx");
  // Only a report waits for the check's answer.
  assert.match(state, /if \(action\.type === "report"\) \{[\s\S]{0,120}await check;\s+\} else \{/);
  assert.match(state, /void check\.then\(\(\) => \{\s+if \(ticket === generation\.current && active\.current\)\s+void reload\(selectedTopic\.current\);\s+\}\);/);
  // The list is refreshed straight after saving, without waiting.
  assert.match(state, /if \(ticket !== generation\.current \|\| !active\.current\) return false;\s+await reload\(selectedTopic\.current\);\s+return true;/);
  assert.doesNotMatch(state, /await backend\.functions\s+\.invoke\("community-moderate", \{ body: \{ postId \} \}\)/);
});
