import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { ActivityRow } from "../components/ActivityRow";
import { FilterStrip, TextAction } from "../components/CommunityControls";
import Discussions from "../components/Discussions";
import MyTestimoniesList from "../components/MyTestimoniesList";
import { Body, Busy, Heading, Notice, Screen, colors } from "../components/quiet-ui";
import { backend } from "../lib/backend";
import { communityCopy } from "../lib/community-copy";
import { storyText } from "../lib/discover";
import { useCommunity } from "../lib/discussion-state";
import { useUnreadCounts } from "../lib/notification-counts";
import { useApp } from "../lib/state";
import { testimonyCopy } from "../lib/testimony-copy";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import type { Localized } from "../lib/content";
import { weekLanguage, weekTopic } from "../lib/week-together";

type ActivityKind = "like" | "save" | "gathering";
type Cursor = { acted_at: string; cursor_key: string };
type ActivityItem = Cursor & {
  id: string;
  item_type: "story" | "testimony" | "discussion" | "gathering" | "chat_group";
  title: Localized | string;
};
const PAGE_SIZE = 10;

export default function MyActivity() {
  const { userId } = useCommunity();
  return <ActivityForAccount key={userId ?? "guest"} />;
}

function ActivityForAccount() {
  const { profile: { language } } = useApp();
  const tr = useInterfaceCopy();
  const unread = useUnreadCounts()?.people.discussions;
  const c = (key: string) => communityCopy(language, key);
  const [view, setView] = useState("testimonies");
  return (
    <Screen back home>
      <Heading>{c("myActivity")}</Heading>
      <FilterStrip
        compact
        value={view}
        options={[
          { value: "testimonies", label: testimonyCopy(language, "mine") },
          { value: "discussions", label: tr("My discussions") },
          { value: "like", label: c("activityLikes") },
          { value: "save", label: c("saved") },
          { value: "gathering", label: c("myGatherings") },
        ]}
        onChange={setView}
      />
      {view === "testimonies" ? <MyTestimoniesList /> : view === "discussions" ? (
        <Discussions
          unread={unread}
          onOpen={(topic) => router.push({ pathname: "/discussion", params: { topic } })}
        />
      ) : (
        <ActivityFeed key={view} kind={view === "like" || view === "gathering" ? view : "save"} />
      )}
    </Screen>
  );
}

function ActivityFeed({ kind }: { kind: ActivityKind }) {
  const { profile: { language } } = useApp();
  const tr = useInterfaceCopy();
  const c = (key: string) => communityCopy(language, key);
  const [history, setHistory] = useState<(Cursor | null)[]>([null]);
  const before = history.at(-1) ?? null;
  const [snapshot, setSnapshot] = useState<{
    cursor: Cursor | null;
    retry: number;
    rows: ActivityItem[];
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    async function load() {
      setFailed(false);
      try {
        if (!backend) throw Error("activity_unavailable");
        const cursor = {
          p_before: before?.acted_at ?? null,
          p_before_key: before?.cursor_key ?? null,
        };
        const { data, error } = kind === "gathering"
          ? await backend.rpc("my_gathering_history", cursor)
          : await backend.rpc("my_community_activity", { ...cursor, p_kind: kind });
        if (error) throw error;
        if (active) setSnapshot({ cursor: before, retry, rows: (data ?? []) as ActivityItem[] });
      } catch {
        if (active) setFailed(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [before, kind, retry]));

  if (failed) return (
    <>
      <Notice text={c("activityLoadError")} />
      <TextAction title={tr("Retry")} icon="refresh-outline" onPress={() => setRetry((value) => value + 1)} />
      {history.length > 1 && (
        <TextAction title={c("previousPage")} icon="chevron-back" onPress={() => setHistory(history.slice(0, -1))} />
      )}
    </>
  );
  if (!snapshot || snapshot.cursor !== before || snapshot.retry !== retry) return <Busy />;
  const { rows } = snapshot;
  const items = rows.slice(0, PAGE_SIZE);
  const hasNext = rows.length > PAGE_SIZE;

  return (
    <>
      {(history.length > 1 || hasNext) && (
        <View style={s.paging}>
          <TextAction
            icon="chevron-back"
            title={c("previousPage")}
            disabled={history.length === 1}
            onPress={() => setHistory(history.slice(0, -1))}
          />
          <Text style={s.page} accessibilityLiveRegion="polite">{history.length.toLocaleString(language)}</Text>
          <TextAction
            icon="chevron-forward"
            title={c("nextPage")}
            disabled={!hasNext}
            onPress={() => setHistory([...history, items[PAGE_SIZE - 1]])}
          />
        </View>
      )}
      {!items.length && <Body>{c(kind === "gathering" ? "activityNoGatherings" : kind === "like" ? "activityNoLikes" : "activityNoSaves")}</Body>}
      <View style={s.list}>
        {items.map((item) => {
          if (item.item_type === "gathering" || item.item_type === "chat_group") {
            const group = item.item_type === "chat_group";
            const title = typeof item.title === "string"
              ? group ? weekTopic(item.title, weekLanguage(language) ?? "en")?.title ?? c("pastChatGroup") : item.title
              : storyText(item.title, language);
            return (
              <ActivityRow
                key={item.cursor_key}
                icon={group ? "people-outline" : "calendar-outline"}
                eyebrow={c(group ? "pastChatGroup" : "liveSessionType")}
                title={title}
                detail={new Date(item.acted_at).toLocaleDateString(language, { dateStyle: "medium" })}
              />
            );
          }
          return (
            <ActivityRow
              key={item.cursor_key}
              icon={item.item_type === "discussion" ? "chatbubbles-outline" : "book-outline"}
              eyebrow={c(item.item_type === "discussion" ? "activityDiscussion"
                : item.item_type === "testimony" ? "activityTestimony" : "editorial")}
              title={typeof item.title === "string" ? item.title : storyText(item.title, language)}
              onPress={() => item.item_type === "discussion"
                ? router.push({ pathname: "/discussion", params: { topic: item.id } })
                : router.push({ pathname: "/story/[id]", params: { id: item.id } })}
            />
          );
        })}
      </View>
    </>
  );
}
const s = StyleSheet.create({
  paging: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  page: { color: colors.muted, fontSize: 14 },
  list: { gap: 8 },
});
