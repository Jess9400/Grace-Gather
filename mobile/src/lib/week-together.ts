import data from "./week-together.json";
import { requireBackend } from "./backend";
import { getItem, setItem } from "./storage";

// "A week together": small private groups that open with at least four people
// and meet for seven days. The questions for the original topics live
// in week-together.json; the server (supabase week_together) decides who is in
// which group and when it opens, closes and is deleted.

export type WeekLanguage = "en" | "pt";
export type WeekDay = {
  name: string;
  question: string;
  then: string;
  verse: { ref: string; text: string };
};
export const WEEK_MINIMUM = 4;

/** Groups exist only in languages whose questions are written. */
export function weekLanguage(language: string): WeekLanguage | null {
  return (data.languages as string[]).includes(language) ? (language as WeekLanguage) : null;
}

export const weekTopicIds = Object.keys(data.topics);

// Groups members suggested and a moderator approved. They come from the server
// with each "state" answer, have a title and one line, and no daily questions.
export type SuggestedTopic = { title: string; lead: string; language: string; open: boolean };
let suggested: Record<string, SuggestedTopic> = {};
export function rememberSuggestedTopics(topics: Record<string, SuggestedTopic> | null | undefined) {
  if (topics && typeof topics === "object") suggested = topics;
}
/** Built-in topics first, then approved suggestions in this language, still open to join. */
export function weekTopicIdsFor(language: WeekLanguage) {
  return [
    ...weekTopicIds,
    ...Object.entries(suggested).filter(([, t]) => t.open && t.language === language).map(([id]) => id),
  ];
}

export function weekTopic(id: string, language: WeekLanguage) {
  const topic = (data.topics as Record<string, (typeof data.topics)["lonely"]>)[id];
  if (!topic) {
    const idea = suggested[id];
    return idea ? { id, title: idea.title, lead: idea.lead, suggested: true, days: [] as WeekDay[] } : null;
  }
  return {
    id,
    title: topic.title[language],
    lead: topic.lead[language],
    suggested: false,
    days: topic.days.map(
      (d): WeekDay => ({
        name: d.name[language],
        question: d.question[language],
        then: d.then[language],
        verse: { ref: d.verse.ref[language], text: d.verse.text[language] },
      }),
    ),
  };
}

/** Day 1 to 7 of the week, by the person's own calendar. */
export function weekDayNumber(startsOn: string, now = new Date()) {
  const [y, m, d] = startsOn.split("-").map(Number);
  const start = new Date(y, m - 1, d).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.max(1, Math.min(7, Math.round((today - start) / 86400000) + 1));
}

export type WeekMine = {
  id?: string;
  topic: string;
  language: string;
  status: "forming" | "open";
  startsOn: string;
  endsAt: string | null;
  week: number;
  ended: boolean;
  count: number;
  stay: boolean | null;
  staying: number;
  /** When someone else last wrote (absent until the server knows it). */
  latestAt?: string | null;
};
export type WeekGroupStage = "upcoming" | "live";
export type WeekLiveTopic = { startsOn: string; endsAt: string; joinable: boolean };
export type WeekState = {
  adult: boolean;
  name: string | null;
  forming: Record<string, { startsOn: string; count: number }>;
  live?: Record<string, WeekLiveTopic>;
  nextMonday: string;
  freeGroupAvailable?: boolean | null;
  multipleGroups?: boolean;
  groups?: WeekMine[];
  mine: WeekMine | null;
};

export function weekGroups(state: WeekState | null | undefined): WeekMine[] {
  return state?.groups ?? (state?.mine ? [state.mine] : []);
}

export function weekRoomParams(groupId: string | undefined) {
  return groupId ? { groupId } : {};
}

export function selectWeekGroup(
  state: WeekState,
  groupId?: string,
  topic?: string,
  stage?: WeekGroupStage,
  language?: WeekLanguage | null,
) {
  const groups = weekGroups(state);
  if (groupId) return groups.find((group) => group.id === groupId);
  if (!topic) return state.mine ?? undefined;
  return groups.find((group) => !group.ended && group.topic === topic &&
    (!language || group.language === language) &&
    (!stage || group.status === (stage === "live" ? "open" : "forming")));
}
export type WeekMessage = {
  id: string;
  body: string;
  name: string;
  mine: boolean;
  created_at: string;
  pending?: boolean;
  key: string;
};
export type WeekMember = {
  key: string;
  name: string;
  mine: boolean;
  friend: "friends" | "sent" | "incoming" | null;
};

/** The server's short error word ("no_links", "rate_limited", …). */
export function weekError(error: unknown) {
  return error instanceof Error ? error.message : "";
}

export async function weekCommand<T>(action: string, payload: Record<string, unknown> = {}) {
  const backend = requireBackend();
  // With the group's state, also learn the titles of suggested groups (an older
  // server without them simply has none).
  const [{ data: result, error }, topics] = await Promise.all([
    backend.rpc("week_together", { p_action: action, p_data: payload }),
    action === "state"
      ? Promise.resolve(backend.rpc("week_suggest", { p_action: "topics", p_data: {} })).catch(() => null)
      : null,
  ]);
  if (error) throw Error(error.message);
  if (topics && !topics.error) rememberSuggestedTopics(topics.data as Record<string, SuggestedTopic>);
  return result as T;
}

/** Suggesting a group, and the moderators' review of suggestions. */
export async function weekSuggest<T>(action: "suggest" | "mine" | "review_list" | "review", payload: Record<string, unknown> = {}) {
  const { data: result, error } = await requireBackend().rpc("week_suggest", { p_action: action, p_data: payload });
  if (error) throw Error(error.message);
  return result as T;
}
export type WeekSuggestion = { title: string; status: "pending" | "approved" | "declined" | "closed"; createdAt: string };

/**
 * Saves the message (fast) and returns; the safety check then runs in the
 * background and `onChecked` is called when it has finished, so the screen
 * can show the result at once instead of waiting for its next refresh.
 * A check that could not run is tried once more. A message stays waiting for
 * a moderator only if the check still cannot run.
 */
export async function sendWeekMessage(body: string, groupId?: string, onChecked?: () => void) {
  const result = await weekCommand<{ id?: string }>("send_for_review", { body, ...weekRoomParams(groupId) });
  if (!result.id) return;
  const check = () => requireBackend().functions.invoke("community-moderate", {
    body: { postId: result.id, kind: "group" },
  }).then((r) => (r.data as { publication?: string; reason?: string } | null) ?? null).catch(() => null);
  void (async () => {
    const first = await check();
    if (!first || (first.publication === "pending" && first.reason === "check_unavailable")) {
      await new Promise((done) => setTimeout(done, 2000));
      await check();
    }
    onChecked?.();
  })();
}

// Home shows one line about the group; it can live with an answer up to a
// minute old, so opening Home does not ask the server every time.
let remembered: { at: number; language: string; state: WeekState } | null = null;
export async function weekStateFor(language: WeekLanguage, maxAgeMs = 0) {
  if (remembered && remembered.language === language && Date.now() - remembered.at < maxAgeMs)
    return remembered.state;
  const state = await weekCommand<WeekState>("state", { language });
  remembered = { at: Date.now(), language, state };
  return state;
}
export function forgetWeekState() {
  remembered = null;
}

// "New answers": the phone remembers when the group was last opened, and the
// cards compare that with the time someone else last wrote.
const SEEN_KEY = "week-seen";
export async function weekSeenAt() {
  return (await getItem(SEEN_KEY)) ?? "";
}
const time = (at: string | null | undefined) => (at ? Date.parse(at) || 0 : 0);
export async function markWeekSeen(at: string | null | undefined) {
  if (time(at) > time(await weekSeenAt())) await setItem(SEEN_KEY, at as string);
}
export function weekHasNew(mine: WeekMine | null, seenAt: string) {
  return !!mine && mine.status === "open" && !mine.ended && time(mine.latestAt) > time(seenAt);
}

/** How many different people wrote on a given day of the first week. */
export function weekAnsweredOn(messages: WeekMessage[], startsOn: string, day: number) {
  return new Set(
    messages.filter((m) => weekDayNumber(startsOn, new Date(m.created_at)) === day).map((m) => m.key),
  ).size;
}

/** Reporting and blocking reuse the group chat safety tools staff already review. */
export async function weekSafety(action: "report" | "block", message: string) {
  const { error } = await requireBackend().rpc("group_chat_command", {
    p_action: action,
    p_data: action === "report" ? { message, reason: "Reported in a week group" } : { message },
  });
  if (error) throw Error(error.message);
}

/** The public name others see, shared with friends and discussions. */
export async function setWeekName(name: string) {
  const { error } = await requireBackend().rpc("group_chat_command", {
    p_action: "name",
    p_data: { name },
  });
  if (error) throw Error(error.message);
}
