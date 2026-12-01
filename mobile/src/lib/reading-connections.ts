import type { Friend } from "./friends";
import type { PlanInvite, StudyNote } from "./study-notebook";

// A failed friend-directory lookup must not erase already accepted plan rooms.
export async function readingConnections(
  invitations: () => Promise<PlanInvite[]>,
  friends: () => Promise<{ links: Friend[] }>,
) {
  const [plans, people] = await Promise.allSettled([invitations(), friends()]);
  if (plans.status === "rejected") throw plans.reason;
  return {
    invites: plans.value,
    peers:
      people.status === "fulfilled"
        ? people.value.links.filter((friend) => friend.status === "accepted")
        : [],
    friendsUnavailable: people.status === "rejected",
  };
}
export function eligibleNotePartners(note: StudyNote, invites: PlanInvite[]) {
  return invites.filter(
    (invite) =>
      invite.status === "accepted" &&
      (note.kind !== "plan" || String(invite.plan) === String(note.context_id)),
  );
}
export function availableReadingPeers(
  plan: number | null,
  peers: Friend[],
  invites: PlanInvite[],
) {
  return plan === null
    ? []
    : peers.filter(
        (peer) =>
          !invites.some(
            (invite) => invite.plan === plan && invite.peer === peer.peer,
          ),
      );
}

/** One plan in the list, without changing any room's membership or note access. */
export function readingPlanGroups(invites: PlanInvite[], self?: string | null) {
  const plans = new Map<
    number,
    {
      plan: number;
      rooms: PlanInvite[];
      people: { peer: string; name: string; status: "accepted" | "pending" }[];
    }
  >();
  for (const room of invites) {
    let plan = plans.get(room.plan);
    if (!plan) {
      plan = { plan: room.plan, rooms: [], people: [] };
      plans.set(room.plan, plan);
    }
    if (plan.rooms.some((other) => other.id === room.id)) continue;
    plan.rooms.push(room);
    const members = room.group
      ? (room.members ?? [])
      : [{ peer: room.peer, name: room.name, status: room.status }];
    for (const member of members) {
      if (member.peer === self) continue;
      const previous = plan.people.find(
        (person) => person.peer === member.peer,
      );
      if (!previous) plan.people.push({ ...member });
      else if (member.status === "accepted") previous.status = "accepted";
    }
  }
  return [...plans.values()];
}

/** Further invitations to a plan extend its owned group, instead of starting a pair/group per friend. */
export function ownedReadingGroup(invites: PlanInvite[], plan: number | null) {
  return invites.find(
    (room) =>
      room.group &&
      room.owner &&
      room.status === "accepted" &&
      room.plan === plan,
  );
}
