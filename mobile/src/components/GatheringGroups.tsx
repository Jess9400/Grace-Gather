import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { communityCopy } from "../lib/community-copy";
import { weekCopy, weekFormingLine } from "../lib/week-copy";
import {
  weekCommand,
  weekGroups,
  weekLanguage,
  weekRoomParams,
  weekTopic,
  weekTopicIdsFor,
  type WeekGroupStage,
  type WeekState,
} from "../lib/week-together";
import { Body, Busy, Notice } from "./community-ui";
import GatherPhotoCard from "./GatherPhotoCard";
import { weekArtView } from "./WeekArt";
import { proBillingUIEnabled } from "../lib/membership";
import { recall, remember } from "../lib/remember";

export function useGatheringGroups(stage: WeekGroupStage | null, query: string) {
  const { profile } = useApp();
  const { userId } = useCommunity();
  const language = weekLanguage(profile.language);
  const c = (key: string) => communityCopy(profile.language, key);
  const key = userId && language ? `${userId}:${language}` : null;
  const [loaded, setLoaded] = useState<{ key: string; state: WeekState | null } | null>(null);
  const browsing = !!stage;
  useFocusEffect(useCallback(() => {
    if (!key || !language || !browsing) return;
    let focused = true;
    let fetching = false;
    async function refresh() {
      if (fetching || !key) return;
      fetching = true;
      try {
        const state = await weekCommand<WeekState>("state", { language });
        remember(`groups:${key}`, state);
        if (focused) setLoaded({ key, state });
      } catch {
        if (focused) setLoaded((old) => old?.key === key && old.state ? old : { key, state: null });
      } finally {
        fetching = false;
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      focused = false;
      clearInterval(timer);
    };
  }, [key, language, browsing]));

  if (!language || !key || !stage) return { cards: [], status: null };
  // Until the fresh answer arrives, what was shown last time.
  const lastState = recall<WeekState>(`groups:${key}`);
  const current = loaded?.key === key ? loaded : lastState ? { key, state: lastState } : null;
  const state = current?.state;
  const activeGroups = weekGroups(state).filter((group) => !group.ended);
  const blockedByMembership = !state?.multipleGroups && activeGroups.length > 0;
  const say = (copyKey: Parameters<typeof weekCopy>[1]) => weekCopy(language, copyKey);
  const searchText = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(language);
  const search = searchText(query.trim());
  // Upcoming: the groups closest to opening come first ("One more and it opens").
  const ids = state ? weekTopicIdsFor(language).map((id, order) => ({ id, order }))
    .sort((a, b) => stage === "upcoming"
      ? (state.forming[b.id]?.count ?? 0) - (state.forming[a.id]?.count ?? 0) || a.order - b.order
      : a.order - b.order)
    .map(({ id }) => id) : [];
  const topics = state ? ids.flatMap((id) => {
    const topic = weekTopic(id, language);
    if (!topic || !searchText(`${topic.title} ${topic.lead}`).includes(search)) return [];
    const mine = activeGroups.find((group) => group.topic === id && group.language === language);
    const live = state.live?.[id] ?? (mine?.status === "open" ? { joinable: false } : undefined);
    const forming = state.forming[id];
    if (stage === "live" ? !live : live && !forming && mine?.status !== "forming") return [];

    const joined = stage === "live" ? mine?.status === "open" : mine?.status === "forming";
    // Every group can be opened and looked at. Someone on Free who is
    // already in a group meets the Pro offer when they tap Join there, not a
    // closed door here. (An app version without checkout keeps the old note.)
    const closedToFree = blockedByMembership && !proBillingUIEnabled();
    const canOpen = joined || (!mine && !closedToFree && (stage === "upcoming" || live?.joinable));
    // A waiting group has no date: it opens the moment four people are in.
    const status = stage === "live" ? c("liveNow") : weekCopy(language, "opensAtFour");
    const detail = stage === "upcoming"
      ? weekFormingLine(language, forming?.count ?? 0)
      : joined ? topic.lead : live?.joinable ? say("groupJoinable") : say("groupJoiningClosed");
    return [{
      topic, status, joined, canOpen, groupId: mine?.id,
      detail: closedToFree && !joined ? say("alreadyInGroup") : detail,
    }];
  }) : [];

  const open = (topic: string, joined: boolean, groupId?: string) => {
    if (joined) router.push({ pathname: "/week", params: weekRoomParams(groupId) });
    else router.push({ pathname: "/week", params: { topic, stage } });
  };
  const status = !current ? <Busy /> : !state
    ? <Notice text={say("groupsOffline")} />
    : !topics.length
      ? <Body small>{say(search ? "noMatchingGroups" : stage === "live" ? "noLiveGroups" : "noUpcomingGroups")}</Body>
      : null;
  const cards = topics.map(({ topic, status, joined, canOpen, detail, groupId }) => (
    <GatherPhotoCard
      key={topic.id}
      tradition={profile.tradition}
      view={weekArtView(topic.id)}
      compact
      typeLabel={say("chatGroup")}
      eyebrow={status}
      title={topic.title}
      detail={joined ? `${say("youreInShort")} · ${detail}` : detail}
      action={canOpen ? say(joined ? "open" : stage === "live" ? "joinLiveGroup" : "viewGroup") : undefined}
      onPress={canOpen ? () => open(topic.id, joined, groupId) : undefined}
    />
  ));
  return { cards, status };
}
