import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

test("the host starts their gathering with the microphone on", () => {
  const page = read("src/app/gathering/[id].tsx");
  assert.match(page, /item\.hosting \?[\s\S]*?startGathering[\s\S]*?audio\.join\(id, invite, speaker, \{ mic: true \}\)/);
  // Guests still join listening.
  assert.match(page, /"joinMuted"[\s\S]*?audio\.join\(id, invite, speaker\)\}/);
  assert.match(page, /c\(item\.hosting \? "hostJoinNotice" : "joinNotice"\)/);
  assert.match(page, /!item\.hosting && <GatheringSafetyReport/);
});

test("joining with mic switches it on only for people allowed to speak", () => {
  const room = read("src/lib/audio-room.tsx");
  assert.match(room, /options\.mic && access\.canSpeak/);
  assert.match(room, /allowMicrophone\(\)\)\s*await room\.localParticipant\.setMicrophoneEnabled\(true\)/);
});

test("host copy exists in every language", async () => {
  const copy = read("src/lib/community-copy.ts");
  for (const key of ["youAreHosting", "hostJoinNotice", "startGathering", "hostStartsNote"]) {
    const block = copy.match(new RegExp(`  ${key}: \\[([\\s\\S]*?)\\],`));
    assert.ok(block, key);
    assert.equal(block[1].match(/^\s*"/gm).length, 4, key);
  }
});
