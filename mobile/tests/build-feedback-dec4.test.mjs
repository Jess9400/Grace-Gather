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
  assert.match(discover, /discussion=\{\{ count, onPress: \(\) => openDiscussion\(topic\.id\)/);
  assert.doesNotMatch(discover, /View all comments|replyCount\(/);
  const actions = read("components/PostActions.tsx");
  assert.match(actions, /flexWrap: discussion \? "nowrap" : "wrap"/);
  assert.match(actions, /communityCopy\(language, "commentsHeading"\)/);
  assert.match(actions, /onPress=\{discussion\.onPress\}/);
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
  assert.match(discussions, /<Button compact[\s\S]*?compose: "1"/);
  assert.doesNotMatch(explore, /"myTestimonies"|view: "groups"/);
  assert.doesNotMatch(discussions, /view: "mine"/);
  assert.match(read("components/AccountMenuContent.tsx"), /"\/my-activity"/);
});

test("discussion forms open directly using the profile name without a directory prompt", () => {
  const friends = read("app/friends.tsx");
  const discussions = read("components/Discussions.tsx");
  // The profile name, when it has at least three letters; there is no placeholder.
  assert.match(friends, /const discussionName = usableName\(profile\.name\);/);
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
