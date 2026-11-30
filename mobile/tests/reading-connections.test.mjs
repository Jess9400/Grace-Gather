import test from "node:test";
import assert from "node:assert/strict";
import {
  readingConnections,
  eligibleNotePartners,
  availableReadingPeers,
} from "../src/lib/reading-connections.ts";
import { friendShareContent } from "../src/lib/friend-share.ts";
import { recordingTime } from "../src/lib/recording-copy.ts";

const invites = [
  {
    id: "ab",
    plan: 1,
    peer: "b",
    name: "B",
    outgoing: true,
    status: "accepted",
  },
  {
    id: "ac",
    plan: 1,
    peer: "c",
    name: "C",
    outgoing: true,
    status: "accepted",
  },
  {
    id: "ad",
    plan: 2,
    peer: "d",
    name: "D",
    outgoing: true,
    status: "accepted",
  },
  {
    id: "ae",
    plan: 1,
    peer: "e",
    name: "E",
    outgoing: true,
    status: "pending",
  },
];
test("accepted reading rooms survive a failed friends lookup", async () => {
  const result = await readingConnections(
    async () => invites,
    async () => {
      throw Error("directory unavailable");
    },
  );
  assert.deepEqual(result.invites, invites);
  assert.equal(result.friendsUnavailable, true);
  assert.deepEqual(result.peers, []);
  await assert.rejects(
    readingConnections(
      async () => {
        throw Error("plans unavailable");
      },
      async () => ({ links: [] }),
    ),
    /plans unavailable/,
  );
});
test("one plan can have different partners, and sharing offers only accepted eligible rooms", () => {
  const note = {
    verse: "web:PSA.46.1",
    reference: "Psalm 46:1",
    body: "My note",
    updated_at: "",
    kind: "plan",
    context_id: "1",
  };
  assert.deepEqual(
    eligibleNotePartners(note, invites).map((x) => x.id),
    ["ab", "ac"],
  );
  assert.deepEqual(
    eligibleNotePartners(
      { ...note, kind: "personal", context_id: "" },
      invites,
    ).map((x) => x.id),
    ["ab", "ac", "ad"],
  );
  const peers = ["b", "c", "d", "e", "f"].map((peer) => ({
    id: peer,
    peer,
    name: peer,
    status: "accepted",
    outgoing: false,
  }));
  assert.deepEqual(
    availableReadingPeers(1, peers, invites).map((x) => x.peer),
    ["d", "f"],
  );
  assert.deepEqual(availableReadingPeers(null, peers, invites), []);
});
test("iPhone shares a real link without embedding the URL twice; other platforms keep a usable URL", () => {
  const url = "https://example.com/friends?add=token";
  assert.deepEqual(friendShareContent("ios", "Add me", url), {
    message: "Add me",
    url,
  });
  assert.deepEqual(friendShareContent("android", "Add me", url), {
    message: "Add me\n" + url,
  });
  assert.deepEqual(friendShareContent("web", "Add me", url), {
    message: "Add me\n" + url,
  });
});
test("recorder shows elapsed minutes and seconds including its five-minute endpoint", () => {
  assert.equal(recordingTime(0), "00:00");
  assert.equal(recordingTime(59_900), "00:59");
  assert.equal(recordingTime(60_000), "01:00");
  assert.equal(recordingTime(300_000), "05:00");
});
