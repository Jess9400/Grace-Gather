import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const page = readFileSync(root + "src/app/friends.tsx", "utf8");

test("friend settings only edit the username and explain that Profile supplies the display name", () => {
  const profile = readFileSync(root + "src/components/FriendSearchCard.tsx", "utf8");
  for (const screen of [page, profile]) {
    assert.match(screen, /c\("How friends find you"\)/);
    assert.match(screen, /Friends see your profile name and can always find you by username/);
    assert.match(screen, /<UsernameField/);
    assert.doesNotMatch(screen, /Your public name|<Switch|setDiscoverable|setName\(/);
  }
  assert.match(page, /Try their exact @username/);
});

test("chat reports live in the Admin dashboard, not on Your people", () => {
  assert.doesNotMatch(page, /Chat reports/);
  assert.match(readFileSync(root + "src/app/admin/index.tsx", "utf8"), /queue === "chats"/);
});

test("a friend link adds someone you know, after showing whose link it is", () => {
  // Shared from Your people, with the person's private token.
  assert.match(page, /c\("Share my link"\)/);
  assert.match(page, /friendLinkUrl\(token\)/);
  assert.match(readFileSync(root + "src/lib/friends.ts", "utf8"), /friends\?view=friends&add=" \+\s*encodeURIComponent\(token\)/);
  // Opening it previews the name first; adding needs a tap and a public name.
  assert.match(page, /friendInvite\("preview", \{ token: params\.add \}\)/);
  assert.match(page, /if \(!hasName\) await friends\("directory", \{ name: profileName \}\);\s*await friendInvite\("accept", \{ token: params\.add \}\);/);
  // Making a new link turns the old one off.
  assert.match(page, /await friendInvite\("reset"\)/);
});

test("saving the find-me settings folds them into one line with a short Saved", () => {
  assert.match(page, /setEditingFindable\(false\);\s*setSavedFlash\(true\);/);
  assert.match(page, /setTimeout\(\(\) => setSavedFlash\(false\), 3000\)/);
  assert.match(page, /c\("Friends can find you as \{name\}\."\)/);
  // "Change" opens the settings again, with the current username filled in.
  assert.match(page, /onPress=\{\(\) => \{\s*setEditingFindable\(true\);\s*setUsernameDraft\(/);
  assert.match(page, /finding && directoryKnown &&/);
  assert.match(page, /usernamesOn && \(askUsername \|\| \(finding && \(!myUsername \|\| editingFindable\)\)\)/);
});

test("one search field and the share link stay above the separate friend/request tabs", () => {
  const actions = page.indexOf("<View style={s.topActions}>");
  const requests = page.indexOf('friendTab === "requests" && requestsPage.items.map');
  const accepted = page.indexOf('friendTab === "friends" && (accepted.length');
  assert.ok(actions > 0 && requests > actions && accepted > actions);
  assert.match(page, /<View style=\{s.searchBar\}>[\s\S]*?accessibilityLabel=\{c\("Search"\)\}[\s\S]*?<TextInput accessibilityLabel=\{c\("Find friends"\)\}/);
  assert.doesNotMatch(page, /label=\{c\("Find friends"\)\}|setNotice\("Request sent"\)/);
  assert.match(page, /results\?\.filter\(\(person\) => !links\.some/);
});

test("a one-letter profile name is used in discussions, not replaced by Friend", () => {
  const thread = readFileSync(root + "src/app/discussion.tsx", "utf8");
  assert.match(thread, /myName=\{name \|\| tr\("Friend"\)\}/);
  assert.match(page, /const discussionName = displayName \|\| tr\("Friend"\);/);
  assert.doesNotMatch(thread + page, /length >= 2 \? (name|displayName)/);
});
