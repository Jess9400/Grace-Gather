import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { communityCopy } from "../lib/community-copy";
import { weekCopy, weekFormingLine } from "../lib/week-copy";
import {
  weekCommand,
  weekLanguage,
  weekTopic,
  weekTopicIds,
  type WeekGroupStage,
  type WeekState,
} from "../lib/week-together";
import { Body, Busy, Notice, Subheading } from "./community-ui";
import { TextAction } from "./CommunityControls";
import GatherPhotoCard from "./GatherPhotoCard";

export default function GatheringGroups({ stage, query }: { stage: WeekGroupStage; query: string }) {
  const { profile } = useApp();
  const { userId } = useCommunity();
  const language = weekLanguage(profile.language);
  const c = (key: string) => communityCopy(profile.language, key);
  const key = userId && language ? `${userId}:${language}` : null;
  const [loaded, setLoaded] = useState<{ key: string; state: WeekState | null } | null>(null);
  useFocusEffect(useCallback(() => {
    if (!key || !language) return;
    let focused = true;
    let fetching = false;
    async function refresh() {
      if (fetching || !key) return;
      fetching = true;
      try {
        const state = await weekCommand<WeekState>("state", { language });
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
  }, [key, language]));

  if (!language || !key) return null;
  const current = loaded?.key === key ? loaded : null;
  const state = current?.state;
  const ownGroup = state?.mine && !state.mine.ended ? state.mine : null;
  const say = (copyKey: Parameters<typeof weekCopy>[1]) => weekCopy(language, copyKey);
  const searchText = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(language);
  const search = searchText(query.trim());
  const topics = state ? weekTopicIds.flatMap((id) => {
    const topic = weekTopic(id, language);
    if (!topic || !searchText(`${topic.title} ${topic.lead}`).includes(search)) return [];
    const mine = ownGroup?.topic === id && ownGroup.language === language ? ownGroup : null;
    const live = state.live?.[id] ?? (mine?.status === "open" ? { joinable: false } : undefined);
    const forming = state.forming[id];
    if (stage === "live" ? !live : live && !forming && mine?.status !== "forming") return [];

    const joined = stage === "live" ? mine?.status === "open" : mine?.status === "forming";
    const canOpen = joined || (!ownGroup && (stage === "upcoming" || live?.joinable));
    const startsOn = forming?.startsOn ?? state.nextMonday;
    const date = new Intl.DateTimeFormat(language, {
      weekday: "short", day: "numeric", month: "short", timeZone: "UTC",
    }).format(new Date(`${startsOn}T00:00:00Z`));
    const status = stage === "live"
      ? c("liveNow")
      : weekCopy(language, "groupNextOpening", { date });
    const detail = stage === "upcoming"
      ? weekFormingLine(language, forming?.count ?? 0)
      : joined ? topic.lead : live?.joinable ? say("groupJoinable") : say("groupJoiningClosed");
    return [{
      topic, status, joined, canOpen,
      detail: ownGroup && !joined ? say("alreadyInGroup") : detail,
    }];
  }) : [];

  const open = (topic: string, joined: boolean) => {
    if (joined) router.push("/week");
    else router.push({ pathname: "/week", params: { topic, stage } });
  };
  return (
    <View style={s.section}>
      <View style={s.header}>
        <Subheading>{c("chatGroups")}</Subheading>
        <TextAction icon="people-outline" title={say("yourGroups")}
          onPress={() => router.navigate({ pathname: "/friends", params: { view: "groups" } })} />
      </View>
      {!current && <Busy />}
      {current && !state && <Notice text={say("groupsOffline")} />}
      {state && !topics.length && (
        <Body small>{say(search ? "noMatchingGroups" : stage === "live" ? "noLiveGroups" : "noUpcomingGroups")}</Body>
      )}
      {topics.map(({ topic, status, joined, canOpen, detail }) => (
        <GatherPhotoCard
          key={topic.id}
          tradition={profile.tradition}
          eyebrow={`${say("chatGroup")} · ${status}`}
          title={topic.title}
          detail={joined ? `${say("youreInShort")} · ${detail}` : detail}
          action={canOpen ? say(joined ? "open" : stage === "live" ? "joinLiveGroup" : "viewGroup") : undefined}
          onPress={canOpen ? () => open(topic.id, joined) : undefined}
        />
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  section: { gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
});
