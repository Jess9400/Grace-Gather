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
  created_at?: string;
  target: string;
  is_read: boolean;
  /** The friend's public name, on friend notices. */
  name?: string;
  plan?: number;
  event?: "invited" | "accepted" | "comment" | "shared";
};

type Snapshot = {
  data: {
    items?: ActivityItem[];
    unread?: number;
    pendingModeration?: number;
    friendRequests?: number;
  } | null;
  error: { code?: string } | null;
};
// v5 separates incoming friend requests from Notifications. An older server answers PGRST202
// for an unknown function; do not mask other failures as an empty inbox.
export async function activitySnapshot(db: {
  rpc: (name: string) => PromiseLike<Snapshot>;
}): Promise<Snapshot> {
  let result: Snapshot = { data: null, error: null };
  for (const name of [
    "activity_snapshot_v5",
    "activity_snapshot_v4",
    "activity_snapshot_v3",
    "activity_snapshot_v2",
    "activity_snapshot",
  ]) {
    result = await db.rpc(name);
    if (result.error?.code !== "PGRST202") break;
  }
  return result;
}

const FRIEND_COPY = {
  en: {
    label: "Friends",
    request: "{name} sent you a friend request",
    accepted: "You and {name} are now friends",
    someone: "Someone",
  },
  pt: {
    label: "Amigos",
    request: "{name} enviou um pedido de amizade",
    accepted: "Você e {name} agora são amigos",
    someone: "Alguém",
  },
  es: {
    label: "Amigos",
    request: "{name} te envió una solicitud de amistad",
    accepted: "Tú y {name} ahora son amigos",
    someone: "Alguien",
  },
  ru: {
    label: "Друзья",
    request: "{name} хочет добавить вас в друзья",
    accepted: "{name} теперь у вас в друзьях",
    someone: "Кто-то",
  },
};
export function showsInNotifications(kind: ActivityItem["kind"]) {
  return kind !== "friend_request";
}

export function discussionReplyText(language: keyof typeof FRIEND_COPY) {
  return {
    en: "A discussion you joined has a new reply",
    pt: "Uma conversa da qual você participa tem uma nova resposta",
    es: "Hay una nueva respuesta en una conversación en la que participas",
    ru: "Новый ответ в обсуждении, в котором вы участвуете",
  }[language];
}

export function incomingFriendRequestCount(items: ActivityItem[]) {
  return new Set(items.filter((item) => item.kind === "friend_request").map((item) => item.target)).size;
}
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
    const key = JSON.stringify([item.kind, item.target, item.event ?? ""]);
    const group = groups.get(key);
    if (group) {
      group.ids.push(item.id);
      if (
        Date.parse(item.created_at ?? "") >
          Date.parse(group.item.created_at ?? "") ||
        (!group.item.created_at && item.created_at)
      )
        group.item = item;
    } else groups.set(key, { item, ids: [item.id] });
  }
  return [...groups.values()];
}

export function activityDestination(
  item: Pick<ActivityItem, "kind" | "target"> & Partial<Pick<ActivityItem, "id">>,
) {
  if (isFriendNotice(item.kind))
    return {
      pathname: "/friends" as const,
      params: {
        view: "friends",
        ...(item.kind === "friend_request" ? { requests: "1" } : {}),
      },
    };
  if (item.kind === "study_comment")
    return { pathname: "/pro" as const, params: { sharedNotes: item.target } };
  if (item.kind === "study_invitation")
    return { pathname: "/pro" as const, params: { together: item.target } };
  if (item.kind === "discussion_reply") {
    return {
      pathname: "/discussions" as const,
      params: { focusTopic: item.target },
    };
  }
  return {
    pathname: "/confession" as const,
    params: {
      view: "detail",
      item: item.target,
      ...(item.kind === "confession_thanks" && item.id ? { privateThanks: item.id } : {}),
    },
  };
}

const STUDY_COPY = {
  en: {
    someone: "Someone",
    plan: "your reading plan",
    updated: "An update in {plan}",
    invited: "{name} invited you to read {plan}",
    accepted: "{name} accepted your invitation to {plan}",
    comment: "{name} commented on a shared note in {plan}",
    shared: "{name} shared a note in {plan}",
  },
  pt: {
    someone: "Alguém",
    plan: "seu plano de leitura",
    updated: "Uma novidade em {plan}",
    invited: "{name} convidou você para ler {plan}",
    accepted: "{name} aceitou seu convite para {plan}",
    comment: "{name} comentou em uma nota compartilhada em {plan}",
    shared: "{name} compartilhou uma nota em {plan}",
  },
  es: {
    someone: "Alguien",
    plan: "tu plan de lectura",
    updated: "Una novedad en {plan}",
    invited: "{name} te invitó a leer {plan}",
    accepted: "{name} aceptó tu invitación a {plan}",
    comment: "{name} comentó una nota compartida en {plan}",
    shared: "{name} compartió una nota en {plan}",
  },
  ru: {
    someone: "Кто-то",
    plan: "ваш план чтения",
    updated: "Новое в плане «{plan}»",
    invited: "{name} приглашает вас читать «{plan}»",
    accepted: "{name} принимает приглашение читать «{plan}»",
    comment: "{name} комментирует общую заметку в плане «{plan}»",
    shared: "{name} делится заметкой в плане «{plan}»",
  },
};
export function studyNoticeText(
  language: keyof typeof STUDY_COPY,
  item: Pick<ActivityItem, "kind" | "name" | "event">,
  planName?: string,
) {
  const t = STUDY_COPY[language];
  const event =
    item.event === "shared"
      ? "shared"
      : item.kind === "study_comment"
        ? "comment"
        : item.event === "accepted"
          ? "accepted"
          : item.event === "invited"
            ? "invited"
            : "updated";
  return t[event]
    .replace("{name}", item.name?.trim() || t.someone)
    .replace("{plan}", planName?.trim() || t.plan);
}
