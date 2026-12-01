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

test("one plan listing contains all its private rooms and participants without duplicate cards", async () => {
  const { readingPlanGroups } =
    await import("../src/lib/reading-connections.ts");
  const before = structuredClone(invites);
  const plans = readingPlanGroups(invites);
  assert.deepEqual(
    plans.map((p) => p.plan),
    [1, 2],
  );
  assert.deepEqual(
    plans[0].people.map((p) => p.name),
    ["B", "C", "E"],
  );
  assert.deepEqual(
    plans[0].rooms.map((r) => r.id),
    ["ab", "ac", "ae"],
  );
  // Grouping the list does not grant a pair room's notes to its other readers.
  assert.equal(plans[0].rooms[0], invites[0]);
  assert.equal(plans[0].rooms[1], invites[1]);
  assert.equal(plans[0].rooms[2].status, "pending");
  assert.deepEqual(invites, before);
});

test("group members and legacy partners appear once by account identity, retaining each room and pending invite", async () => {
  const { readingPlanGroups } =
    await import("../src/lib/reading-connections.ts");
  const group = {
    id: "group",
    plan: 1,
    peer: "me",
    name: "B, C",
    group: true,
    owner: true,
    outgoing: false,
    status: "accepted",
    members: [
      { peer: "me", name: "Myself", status: "accepted" },
      { peer: "b", name: "B", status: "accepted" },
      { peer: "c", name: "B", status: "accepted" },
      { peer: "e", name: "E", status: "pending" },
    ],
  };
  const result = readingPlanGroups(
    [invites[3], group, invites[0], invites[1], group],
    "me",
  );
  assert.equal(result.length, 1);
  assert.deepEqual(
    result[0].people.map((p) => p.peer),
    ["e", "b", "c"],
  );
  assert.equal(result[0].people.find((p) => p.peer === "e").status, "pending");
  assert.deepEqual(
    result[0].rooms.map((r) => r.id),
    ["ae", "group", "ab", "ac"],
  );
  const acceptedElsewhere = readingPlanGroups([
    invites[3],
    { ...group, members: [{ peer: "e", name: "E", status: "accepted" }] },
  ]);
  assert.equal(acceptedElsewhere[0].people[0].status, "accepted");
  assert.deepEqual(readingPlanGroups([]), []);
});

test("additional friends join the existing owned group for that plan, never another person's group", async () => {
  const { ownedReadingGroup } =
    await import("../src/lib/reading-connections.ts");
  const accepted = { ...invites[0], group: true, owner: true };
  const otherOwner = { ...accepted, id: "other", owner: false };
  const pending = { ...accepted, id: "pending", status: "pending" };
  assert.equal(
    ownedReadingGroup([otherOwner, pending, invites[1], accepted], 1),
    accepted,
  );
  assert.equal(
    ownedReadingGroup([otherOwner, pending, ...invites], 1),
    undefined,
  );
  assert.equal(ownedReadingGroup([accepted], 2), undefined);
  assert.equal(ownedReadingGroup([accepted], null), undefined);
});
