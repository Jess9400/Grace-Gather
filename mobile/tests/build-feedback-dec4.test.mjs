import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) =>
  readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

test("Discover shows the opening post, verse and up to three readable comment previews", () => {
  const discover = read("components/PublicDiscussions.tsx");
  assert.match(discover, /original=\{topic\.body\}/);
  assert.match(discover, /<DiscussionVerse[\s\S]*?id=\{topic\.verseId\}/);
  assert.match(discover, /topic\.replies\.filter\(\(reply\) => canReadPost\(state, reply\)\)/);
  assert.match(discover, /previews: replies\.slice\(-3\)/);
  assert.match(discover, /previews\.map\(\(reply\) =>[\s\S]*?original=\{reply\.body\}/);
  assert.match(discover, /count > previews\.length \? c\("View all comments"\)/);
  assert.doesNotMatch(discover, /DiscussionCard/);
  assert.match(
    read("components/Discussions.tsx"),
    /<DiscussionCard/,
  );
});

test("Discover keeps creation actions and Profile owns the personal shortcuts", () => {
  const explore = read("app/(tabs)/explore.tsx");
  const discussions = read("components/PublicDiscussions.tsx");
  assert.match(explore, /<Button compact[\s\S]*?router\.push\("\/testimonies\/edit"\)/);
  assert.match(explore, /<Body small>\{c\("chatGroupsHint"\)\}<\/Body>/);
  assert.match(discussions, /<Button compact[\s\S]*?compose: "1"/);
  assert.doesNotMatch(explore, /"myTestimonies"|view: "groups"/);
  assert.doesNotMatch(discussions, /view: "mine"/);
  assert.match(read("components/AccountMenuContent.tsx"), /"\/testimonies"/);
});

test("discussion forms open directly using the profile name without a directory prompt", () => {
  const friends = read("app/friends.tsx");
  const discussions = read("components/Discussions.tsx");
  assert.match(friends, /const displayName = profile\.name\.trim\(\)\.slice\(0, 40\)/);
  assert.match(friends, /<StartDiscussion\s*myName=\{discussionName\}/);
  assert.match(friends, /<DiscussionComments\s*topicId=\{topic\}\s*myName=\{discussionName\}/);
  assert.doesNotMatch(discussions, /NamePrompt|onSaveName|ChatThread/);
  assert.match(discussions, /<Button title=\{c\("Post comment"\)\}/);
  assert.match(read("components/PublicDiscussions.tsx"), /pathname: "\/discussion"/);
});

test("a reading plan says a verse can be tapped before the reading, not after it", () => {
  const pro = read("app/pro.tsx");
  const hint = pro.indexOf("{c.tapVerse}");
  const reading = pro.indexOf("<ScriptureText verses={reading}");
  assert.ok(hint > 0 && reading > hint);
});
