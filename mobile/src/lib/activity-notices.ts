export type ActivityItem = {
  id: string;
  kind:
    | "confession_reply"
    | "discussion_reply"
    | "confession_thanks"
    | "study_invitation"
    | "study_comment"
    | "friend_request"
    | "friend_accepted";
  target: string;
  is_read: boolean;
  /** The friend's public name, on friend notices. */
  name?: string;
};

type Snapshot = {
  data: { items?: ActivityItem[]; unread?: number; pendingModeration?: number } | null;
  error: { code?: string } | null;
};
// The newest snapshot the server has: v3 adds friend notices, and an older
// server answers PGRST202 (no such function) for it.
export async function activitySnapshot(db: {
  rpc: (name: string) => PromiseLike<Snapshot>;
}): Promise<Snapshot> {
  let result: Snapshot = { data: null, error: null };
  for (const name of ["activity_snapshot_v3", "activity_snapshot_v2", "activity_snapshot"]) {
    result = await db.rpc(name);
    if (result.error?.code !== "PGRST202") break;
  }
  return result;
}

const FRIEND_COPY = {
  en: { label: "Friends", request: "{name} sent you a friend request", accepted: "You and {name} are now friends", someone: "Someone" },
  pt: { label: "Amigos", request: "{name} enviou um pedido de amizade", accepted: "Você e {name} agora são amigos", someone: "Alguém" },
  es: { label: "Amigos", request: "{name} te envió una solicitud de amistad", accepted: "Tú y {name} ahora son amigos", someone: "Alguien" },
  ru: { label: "Друзья", request: "{name} хочет добавить вас в друзья", accepted: "{name} теперь у вас в друзьях", someone: "Кто-то" },
};
export function isFriendNotice(kind: ActivityItem["kind"]) {
  return kind === "friend_request" || kind === "friend_accepted";
}
export function friendNoticeLabel(language: keyof typeof FRIEND_COPY) {
  return FRIEND_COPY[language].label;
}
export function friendNoticeText(
  language: keyof typeof FRIEND_COPY,
  item: Pick<ActivityItem, "kind" | "name">,
) {
  const copy = FRIEND_COPY[language];
  return copy[item.kind === "friend_request" ? "request" : "accepted"].replace(
    "{name}",
    item.name?.trim() || copy.someone,
  );
}

// One card per destination; retain every unread id so opening the destination
// marks exactly the notifications shown, not any replies arriving later.
export function groupUnreadActivity(items: ActivityItem[]) {
  const groups = new Map<string, { item: ActivityItem; ids: string[] }>();
  for (const item of items) {
    if (item.is_read) continue;
    const key = JSON.stringify([item.kind, item.target]);
    const group = groups.get(key);
    if (group) group.ids.push(item.id);
    else groups.set(key, { item, ids: [item.id] });
  }
  return [...groups.values()];
}

export function activityDestination(
  item: Pick<ActivityItem, "kind" | "target">,
) {
  if (isFriendNotice(item.kind))
    return { pathname: "/friends" as const, params: { view: "friends", ...(item.kind === "friend_request" ? { requests: "1" } : {}) } };
  if (item.kind === "study_comment")
    return { pathname: "/pro" as const, params: { sharedNotes: item.target } };
  if (item.kind === "study_invitation")
    return { pathname: "/pro" as const, params: { together: item.target } };
  if (item.kind === "discussion_reply") {
    return {
      pathname: "/friends" as const,
      params: { topic: item.target, from: "discover" },
    };
  }
  return {
    pathname: "/confession" as const,
    params: { view: "detail", item: item.target },
  };
}
