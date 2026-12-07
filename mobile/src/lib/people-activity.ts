import { requireBackend } from "./backend";
import { refreshPrayerBadges } from "./notification-counts";

export type PeopleActivity = {
  group: number;
  groupUnread?: Record<string, number>;
  comments: number;
  groupReview: number;
  discussions: { id: string; title: string; count: number }[];
};
export type FriendUnread = { link_id: string; unread: number };

async function markRead(kind: "group" | "discussion", ids: string[], topic?: string) {
  if (!ids.length) return;
  const { data, error } = await requireBackend().rpc("people_mark_read", {
    p_kind: kind, p_ids: ids, p_topic: topic ?? null,
  });
  if (error) throw error;
  if (data) refreshPrayerBadges();
}

export function markDiscussionCommentsRead(topic: string, ids: string[]) {
  return markRead("discussion", ids, topic);
}
export function markGroupMessagesRead(ids: string[]) {
  return markRead("group", ids);
}
