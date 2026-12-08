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

test("everyone has a name of at least three letters, and nothing is posted under a placeholder", () => {
  const read = (path) => readFileSync(root + path, "utf8");
  const rule = read("src/lib/profile-name.ts");
  assert.match(rule, /export const MIN_NAME = 3;/);
  assert.match(rule, /return length\(name\) < MIN_NAME;/, "a missing name counts as too short");
  for (const language of ["en", "pt", "es", "ru"]) assert.ok(rule.split(`\n  ${language}: "`).length >= 3, language);
  // Onboarding and Preferences cannot be finished or saved without one.
  for (const screen of ["src/app/onboarding.tsx", "src/app/preferences.tsx"]) {
    const text = read(screen);
    assert.match(text, /if \(nameTooShort\(p\.name\)\) \{\s+setError\(NAME_HINT\[p\.language\]\);\s+return;/, screen);
    assert.match(text, /\{nameTooShort\(p\.name\) && <Body small>\{NAME_HINT\[p\.language\]\}<\/Body>\}/, screen);
  }
  assert.match(read("src/app/onboarding.tsx"), /if \(nameTooShort\(p\.name\)\) return setError\(NAME_HINT\[p\.language\]\);\s+if \(askEmail\) setStep\(2\);/);
  // Discussions: no "Friend" stand-in; posting without a name says what to do.
  assert.match(read("src/app/discussion.tsx"), /myName=\{name\}/);
  assert.doesNotMatch(read("src/app/discussion.tsx"), /tr\("Friend"\)/);
  assert.match(page, /const discussionName = usableName\(profile\.name\);/);
  assert.match(read("src/lib/discussion-state.tsx"), /!usableName\(alias\)\) \{\s+setError\(NAME_NEEDED\[language\]\);\s+return false;/);
  assert.match(read("src/app/week.tsx"), /const displayName = usableName\(profile\.name, 60\) \|\| state\.name;/);
});

test("the add-your-name message comes with a button that opens the profile settings", () => {
  const read = (path) => readFileSync(root + path, "utf8");
  const button = read("src/components/NameNeededButton.tsx");
  assert.match(button, /if \(!isNameNeeded\(message\)\) return null;/);
  assert.match(button, /onPress=\{\(\) => router\.push\("\/preferences"\)\}/);
  for (const language of ["en", "pt", "es", "ru"]) assert.equal(read("src/lib/profile-name.ts").split(`\n  ${language}: "`).length, 4, language);
  // It sits under the message wherever a discussion post can be refused for it.
  assert.equal(read("src/components/Discussions.tsx").split("<NameNeededButton message={error} />").length, 4);
  assert.equal(read("src/components/CommunityBoard.tsx").split("<NameNeededButton message={error} />").length, 3);
  // Saving the settings goes back to where the person was.
  assert.match(read("src/app/preferences.tsx"), /if \(router\.canGoBack\(\)\) router\.back\(\);/);
  // And the reminder clears itself once the name is there.
  assert.match(read("src/lib/discussion-state.tsx"), /error: usableName\(profile\.name\) && isNameNeeded\(error\) \? "" : error,/);
});
