import { useCallback, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import { Body, Busy, Notice, colors, serif } from "./quiet-ui";
import GatherPhotoCard from "./GatherPhotoCard";
import WeekCandles from "./WeekCandles";
import UnreadBadge, { unreadLabel } from "./UnreadBadge";
import { useUnreadCounts } from "../lib/notification-counts";
import {
  weekCommand,
  weekHasNew,
  weekSeenAt,
  weekDayNumber,
  weekLanguage,
  weekTopic,
  weekTopicIds,
  type WeekState,
} from "../lib/week-together";
import { weekCopy, weekFormingLine } from "../lib/week-copy";

// Discover shows every available topic. Your people shows only the group the
// member is in (waiting, open, or just ended), and `empty` when there is none.
export default function WeekCard({
  fallback = null,
  browse = false,
  query = "",
  mineOnly = false,
  empty = null,
}: {
  fallback?: ReactNode;
  browse?: boolean;
  query?: string;
  mineOnly?: boolean;
  empty?: ReactNode;
}) {
  const { profile } = useApp();
  const unread = useUnreadCounts()?.people.group;
  const preferredLanguage = weekLanguage(profile.language);
  const queryLanguage = preferredLanguage ?? (browse ? null : "en");
  const [state, setState] = useState<WeekState | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!queryLanguage) return;
      let active = true;
      void weekCommand<WeekState>("state", { language: queryLanguage })
        .then(async (next) => {
          const at = await weekSeenAt().catch(() => "");
          if (!active) return;
          setState(next);
          setSeen(at);
          setFailed(false);
        })
        .catch(() => {
          if (active) setFailed(true);
        });
      return () => {
        active = false;
      };
    }, [queryLanguage]),
  );
  if (!queryLanguage) return <>{fallback}</>;
  if (!state) {
    if (!browse) return failed ? <>{fallback}</> : null;
    return failed ? (
      <Notice text={weekCopy(queryLanguage, "groupsOffline")} />
    ) : (
      <Busy />
    );
  }
  const mine = state.mine && !state.mine.ended ? state.mine : null;
  const lang = preferredLanguage ?? weekLanguage(mine?.language ?? "");
  if (!lang) return <>{fallback}</>;
  const topic = weekTopic(mine?.topic ?? weekTopicIds[0], lang);
  if (!topic) return null;
  const open = () => router.push("/week");

  const openGroup = mine?.status === "open";
  const day = openGroup ? weekDayNumber(mine.startsOn) : 1;
  const question =
    mine && mine.week > 1
      ? weekCopy(lang, "openWeek")
      : topic.days[day - 1].question;
  const groupUnread = unread ?? 0;
  const currentGroup = openGroup ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        weekCopy(lang, "yourGroup"),
        weekCopy(lang, "day", { n: day }),
        groupUnread > 0 && unreadLabel(profile.language, groupUnread),
        question,
      ].filter(Boolean).join(". ")}
      onPress={open}
      style={({ pressed }) => [s.card, s.mine, groupUnread > 0 && s.unread, pressed && { opacity: 0.85 }]}
    >
      <WeekCandles lit={day} small />
      <View style={s.cardHeader}>
        <Text style={s.eyebrow}>
          {`${weekCopy(lang, "yourGroup")} · ${weekCopy(lang, "day", { n: day })}`.toUpperCase()}
        </Text>
        <UnreadBadge language={profile.language} count={groupUnread} />
      </View>
      <Text style={s.question}>{question}</Text>
      <View style={s.row}>
        <Text style={s.note}>
          {topic.title}
          {unread === undefined && seen !== null && weekHasNew(mine, seen) && (
            <Text
              style={s.fresh}
            >{`  ·  ${weekCopy(lang, "newAnswers")}`}</Text>
          )}
        </Text>
        <View style={s.button}>
          <Text style={s.buttonText}>{weekCopy(lang, "open")}</Text>
        </View>
      </View>
    </Pressable>
  ) : null;

  if (browse) {
    const filter = (value: string) =>
      value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase(lang);
    const search = filter(query.trim());
    const topics = weekTopicIds
      .map((id) => weekTopic(id, lang))
      .filter((item) => item !== null)
      .filter((item) => filter(`${item.title} ${item.lead}`).includes(search));
    if (!topics.length)
      return <Body>{weekCopy(lang, "noMatchingGroups")}</Body>;

    return (
      <>
        {topics.map((item) => {
          const joined = mine?.topic === item.id;
          return (
            <View key={item.id}>
              {joined && currentGroup ? (
                currentGroup
              ) : (
                <GatherPhotoCard
                  tradition={profile.tradition}
                  eyebrow={weekCopy(lang, joined ? "yourGroup" : "chatGroup")}
                  title={item.title}
                  detail={
                    joined ? weekFormingLine(lang, mine.count) : item.lead
                  }
                  action={weekCopy(lang, joined ? "open" : "viewGroup")}
                  onPress={
                    joined
                      ? open
                      : () =>
                          router.push({
                            pathname: "/week",
                            params: { topic: item.id },
                          })
                  }
                />
              )}
            </View>
          );
        })}
      </>
    );
  }
  if (currentGroup) return currentGroup;
  if (mineOnly) {
    // A week that has just ended stays here, read-only, while friends can still be added.
    const last = state.mine?.ended ? state.mine : null;
    const lastTopic = last ? weekTopic(last.topic, lang) : null;
    if (last && lastTopic)
      return (
        <GatherPhotoCard
          tradition={profile.tradition}
          eyebrow={weekCopy(lang, "yourGroup")}
          title={lastTopic.title}
          detail={weekCopy(lang, "ended")}
          action={weekCopy(lang, "open")}
          onPress={open}
        />
      );
    if (!mine) return <>{empty}</>;
  }

  const count = mine ? mine.count : (state.forming[topic.id]?.count ?? 0);
  return (
    <GatherPhotoCard
      tradition={profile.tradition}
      eyebrow={`${weekCopy(lang, "eyebrow")} · ${weekCopy(lang, "opensMonday")}`}
      title={topic.title}
      detail={`${mine ? weekCopy(lang, "youreIn") + " " : ""}${weekFormingLine(lang, count)}`}
      action={weekCopy(lang, mine ? "open" : count > 0 ? "join" : "joinFirst")}
      onPress={open}
    />
  );
}
const s = StyleSheet.create({
  card: {
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#C9A45C88",
    backgroundColor: colors.white,
  },
  mine: { padding: 18, gap: 8, backgroundColor: "#3A2817" },
  unread: { borderColor: colors.goldInk },
  cardHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  eyebrow: {
    color: colors.goldInk,
    fontSize: 11.5,
    letterSpacing: 2,
    fontWeight: "600",
  },
  question: {
    color: "#FFF8E9",
    fontFamily: serif,
    fontSize: 23,
    lineHeight: 29,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  fresh: { color: colors.goldInk, fontWeight: "600" },
  note: { color: colors.muted, fontSize: 14, lineHeight: 20, flex: 1 },
  button: {
    backgroundColor: colors.green,
    borderRadius: 20,
    minHeight: 44,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
  buttonText: { color: colors.paper, fontWeight: "600", fontSize: 15 },
});
