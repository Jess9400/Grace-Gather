import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../lib/state";
import { colors, serif } from "./quiet-ui";
import GatherPhotoCard from "./GatherPhotoCard";
import CategoryTag from "./CategoryTag";
import WeekCandles from "./WeekCandles";
import UnreadBadge, { unreadLabel } from "./UnreadBadge";
import { useUnreadCounts } from "../lib/notification-counts";
import {
  weekHasNew,
  weekDayNumber,
  weekLanguage,
  weekRoomParams,
  weekTopic,
  type WeekMine,
} from "../lib/week-together";
import { weekCopy, weekFormingLine } from "../lib/week-copy";

export default function WeekCard({ mine, seen }: { mine: WeekMine; seen: string }) {
  const { profile } = useApp();
  const people = useUnreadCounts()?.people;
  const unread = mine.id && people?.groupUnread ? people.groupUnread[mine.id] ?? 0 : people?.group;
  const lang = weekLanguage(profile.language) ?? weekLanguage(mine.language);
  if (!lang) return null;
  const topic = weekTopic(mine.topic, lang);
  if (!topic) return null;
  const open = () => router.push({ pathname: "/week", params: weekRoomParams(mine.id) });
  const typeLabel = weekCopy(lang, "chatGroup");

  const openGroup = mine.status === "open";
  const day = openGroup ? weekDayNumber(mine.startsOn) : 1;
  const status = weekCopy(lang, "day", { n: day });
  const question = mine.week > 1
    ? weekCopy(lang, "openWeek")
    : topic.days[day - 1]?.question ?? (topic.lead || topic.title);
  const groupUnread = unread ?? 0;
  const currentGroup = openGroup ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        typeLabel,
        status,
        groupUnread > 0 && unreadLabel(profile.language, groupUnread),
        question,
      ].filter(Boolean).join(". ")}
      onPress={open}
      style={({ pressed }) => [s.card, s.mine, groupUnread > 0 && s.unread, pressed && { opacity: 0.85 }]}
    >
      <WeekCandles lit={day} small />
      <View style={s.cardHeader}>
        <View style={s.metadata}>
          <CategoryTag label={typeLabel} />
          <Text style={s.eyebrow}>{status.toUpperCase()}</Text>
        </View>
        <UnreadBadge language={profile.language} count={groupUnread} />
      </View>
      <Text style={s.question}>{question}</Text>
      <View style={s.row}>
        <Text style={s.note}>
          {topic.title}
          {unread === undefined && weekHasNew(mine, seen) && (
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

  if (currentGroup) return currentGroup;

  return (
    <GatherPhotoCard
      tradition={profile.tradition}
      typeLabel={typeLabel}
      eyebrow={`${weekCopy(lang, "eyebrow")} · ${weekCopy(lang, "opensAtFour")}`}
      title={topic.title}
      detail={`${weekCopy(lang, "youreIn")} ${weekFormingLine(lang, mine.count)}`}
      action={weekCopy(lang, "open")}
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
  metadata: { flexShrink: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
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
