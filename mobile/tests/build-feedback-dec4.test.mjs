import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Discover shows the opening post, verse and two readable reply previews", () => {
  const discover = read("components/PublicDiscussions.tsx");
  assert.match(discover, /original=\{topic\.body\}/);
  assert.match(discover, /<DiscussionVerse[\s\S]*?id=\{topic\.verseId\}/);
  assert.match(discover, /topic\.replies\.filter\(\(reply\) => canReadPost\(state, reply\)\)/);
  assert.match(discover, /previews: replies\.slice\(-2\)/);
  assert.match(discover, /previews\.map\(\(reply\) =>[\s\S]*?original=\{reply\.body\}/);
  assert.doesNotMatch(discover, /DiscussionCard/);
  assert.match(
    read("components/Discussions.tsx"),
    /<DiscussionCard/,
  );
});

test("all Discover tabs use the same action row and testimonies can be opened from the feed", () => {
  const explore = read("app/(tabs)/explore.tsx");
  const discussions = read("components/PublicDiscussions.tsx");
  assert.equal((explore.match(/<DiscoverActions/g) ?? []).length, 2);
  assert.match(discussions, /<DiscoverActions/);
  assert.match(explore, /title: c\("myTestimonies"\),\s*onPress: \(\) => router\.push\("\/testimonies"\)/);
});

test("a reading plan says a verse can be tapped before the reading, not after it", () => {
  const pro = read("app/pro.tsx");
  const hint = pro.indexOf("{c.tapVerse}");
  const reading = pro.indexOf("<ScriptureText verses={reading}");
  assert.ok(hint > 0 && reading > hint);
});
