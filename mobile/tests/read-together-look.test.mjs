import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(
  new URL("../src/components/ReadingTogether.tsx", import.meta.url),
  "utf8",
);

test("each shared reading is one card that opens with a tap", () => {
  assert.match(
    source,
    /onPress=\{\(\) => open\(invite\)\}[\s\S]{0,200}<NoteBox style=\{s\.cardRow\}>\s*<Rings names=\{people\} \/>/,
  );
  // The person's initial sits in a gold ring, as on shared notes.
  assert.match(source, /ring: \{[\s\S]{0,160}borderColor: colors\.gold/);
});

test("an invitation to answer says who invited and keeps both answers", () => {
  const card = source.slice(
    source.indexOf("<NoteBox key={invite.id} style={s.invited}>"),
  );
  assert.match(card, /c\.invitedYou\s*\.replace\("\{name\}", invite\.name\)/);
  assert.match(card, /title=\{c\.accept\}[\s\S]*response: "accepted"/);
  assert.match(card, /title=\{c\.decline\}[\s\S]*response: "declined"/);
  assert.match(card, /invite\.group \? c\.groupConsent : c\.consent/);
});

test("Invite someone stays in view under the list, outside the scroll area", () => {
  const footer = source.slice(source.indexOf("</SheetScroll>"));
  assert.match(
    footer,
    /!inviting && !selected && tab === "readings"[\s\S]{0,200}wide\s*icon="person-add-outline"\s*title=\{c\.inviteSomeone\}/,
  );
  // Only one Invite someone button: it no longer also sits above the list.
  assert.equal(source.split("title={c.inviteSomeone}").length - 1, 1);
});

test("the overview omits earlier private readings once a plan has an accepted group", () => {
  assert.match(
    source,
    /invite\.group \|\|\s*invite\.status === "pending" \|\|\s*!row\.rooms\.some\(\s*\(room\)\s*=>\s*room\.group && room\.status === "accepted",?\s*\)/,
  );
  assert.doesNotMatch(source, /showPrivate|privateReadings/);
});

test("the overview alone has tabs and a selected plan shows its notes under Continue reading", () => {
  assert.match(source, /!selected && \(\s*<FilterStrip\s+compact\s+tabs/);
  assert.match(source, /!selected && tab === "notes" \? \(\s*<SharedReadingNotes[\s\S]*?room=\{null\}/);
  assert.match(source, /onPress=\{\(\) => onReadPlan\(selected.plan\)\}[\s\S]*?\{c.sharedNotes\}[\s\S]*?<SharedReadingNotes[\s\S]*?room=\{selected\}/);
  const menu = source.slice(source.indexOf("{options && !inviting && selected"));
  assert.match(menu, /style=\{\[s\.menu, \{ top: menuTop \}\]\}/);
  assert.match(menu, /\(!selected.group \|\| selected.owner\)[\s\S]*?c\.inviteAnother[\s\S]*?beginInvite\(\)/);
  assert.match(menu, /title=\{c\.leave\}[\s\S]*?setLeaving\(true\)/);
  assert.match(source, /joinedNames \|\| c\.readingGroup/);
  assert.match(source, /member.status === "accepted"\)\s*\.map\(\(member\) => member.name\)/);
});

test("an overview note opens its exact accepted plan and keeps its own comment controls", () => {
  const notes = readFileSync(new URL("../src/components/SharedReadingNotes.tsx", import.meta.url), "utf8");
  const thread = readFileSync(new URL("../src/components/SharedNoteThread.tsx", import.meta.url), "utf8");
  assert.match(notes, /r.id === note.invitation && r.status === "accepted"/);
  assert.match(notes, /\(\) => onOpenPlan\(plan\)/);
  assert.match(source, /room=\{null\}[\s\S]*?onOpenPlan=\{open\}/);
  assert.match(thread, /onPress=\{onOpenPlan\}[\s\S]*?<\/Pressable>[\s\S]*?onPress=\{\(\) => setExpanded\(!expanded\)\}/);
});

test("only the author can open note actions, and starting a public discussion opens a draft", () => {
  const thread = readFileSync(new URL("../src/components/SharedNoteThread.tsx", import.meta.url), "utf8");
  const menu = readFileSync(new URL("../src/components/SharedNoteMenu.tsx", import.meta.url), "utf8");
  assert.match(thread, /\{note.mine && \(\s*<Pressable[\s\S]*?onPress=\{openNoteOptions\}/);
  assert.match(thread, /setStudyDiscussionBody\(note.body\)[\s\S]*?compose: "1"/);
  assert.match(menu, /title=\{menu.publicLabel\}\s*onPress=\{\(\) => setConfirm\("public"\)\}/);
  assert.match(menu, /title=\{menu.draftLabel\}[\s\S]*?menu.onPublic\(\)/);
  assert.match(menu, /<ActionMenuPanel/);
  assert.match(menu, /title=\{menu.unshareLabel\}\s*onPress=\{\(\) => \{\s*if \(compactActions\) \{\s*setConfirm\("unshare"\)/);
  assert.match(menu, /confirm === "unshare"[\s\S]*?destructive[\s\S]*?menu.onUnshare\?\.\(\)/);
  assert.match(source, /<SharedNoteMenuHost[\s\S]*?<SheetScroll/);
});
