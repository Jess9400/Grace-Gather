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
