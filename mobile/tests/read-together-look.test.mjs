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
  assert.match(source, /!selected && \(\s*<View style=\{s.tabs\} accessibilityRole="tablist">/);
  assert.match(source, /!selected && tab === "notes" \? \(\s*<SharedReadingNotes[\s\S]*?room=\{null\}/);
  assert.match(source, /onPress=\{\(\) => onReadPlan\(selected.plan\)\}[\s\S]*?\{c.sharedNotes\}[\s\S]*?<SharedReadingNotes[\s\S]*?room=\{selected\}/);
  assert.match(source, /options && selected.group && \(/);
  assert.match(source, /options && \(!selected.group \|\| selected.owner\) && \(/);
});
