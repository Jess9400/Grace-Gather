import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useApp } from "../lib/state";
import { serif } from "./quiet-ui";
import type { Language } from "../lib/content";
import {
  weekDayNumber,
  weekLanguage,
  weekTopic,
  weekTopicIds,
  type WeekState,
} from "../lib/week-together";
import { weekCopy, weekFormingLine } from "../lib/week-copy";

// One line on Home about "A week together": an invitation before you join,
// then your group and today's question. It looks like the Advent line; `slim`
// is one short row for when the two share a box. HomeToday loads the state.
export function weekLineShown(state: WeekState | null, language: Language) {
  const lang = weekLanguage(language);
  return !!lang && !!state && !!weekTopic(state.mine?.topic ?? weekTopicIds[0], lang);
}

export default function WeekHomeLine({
  state,
  onOpen,
  slim = false,
  fresh = false,
}: {
  state: WeekState;
  /** Someone has written since this person last opened the group. */
  fresh?: boolean;
  onOpen?: () => void;
  slim?: boolean;
}) {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  if (!lang) return null;
  const mine = state.mine && !state.mine.ended ? state.mine : null;
  const topic = weekTopic(mine?.topic ?? weekTopicIds[0], lang);
  if (!topic) return null;
  let eyebrow: string;
  let title: string;
  // The slim row has room for a few words before the title.
  let short: string;
  if (mine?.status === "open") {
    const day = weekDayNumber(mine.startsOn);
    eyebrow = `${weekCopy(lang, "yourGroup")} · ${fresh ? weekCopy(lang, "newAnswers") : weekCopy(lang, "day", { n: day })}`;
    short = fresh ? weekCopy(lang, "newAnswers") : weekCopy(lang, "dayShort", { n: day });
    title = mine.week > 1 ? weekCopy(lang, "openWeek") : topic.days[day - 1].question;
  } else if (mine) {
    eyebrow = `${weekCopy(lang, "eyebrow")} · ${weekCopy(lang, "youreInShort")}`;
    short = weekCopy(lang, "group");
    title = weekFormingLine(lang, mine.count);
  } else {
    eyebrow = `${weekCopy(lang, "eyebrow")} · ${weekCopy(lang, "opensMonday")}`;
    short = weekCopy(lang, "group");
    title = topic.title;
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow}. ${title}`}
      onPress={() => {
        onOpen?.();
        router.push("/week");
      }}
      style={({ pressed }) => [slim ? s.slim : s.card, pressed && { opacity: 0.8 }]}
    >
      <View style={[s.icon, slim && s.slimIcon]} importantForAccessibility="no" accessibilityElementsHidden>
        <Ionicons name="people" size={slim ? 16 : 18} color="#F2C478" />
      </View>
      {slim ? (
        <Text style={s.slimText} numberOfLines={1}>
          <Text style={s.slimEyebrow}>{short.toUpperCase()}  </Text>
          {title}
        </Text>
      ) : (
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.eyebrow}>{eyebrow.toUpperCase()}</Text>
          <Text style={s.title} numberOfLines={2}>
            {title}
          </Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={18} color="#E6CE99" />
    </Pressable>
  );
}
// The same shape as the Advent line (AdventCard), so the two sit together.
const s = StyleSheet.create({
  slim: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 12 },
  slimIcon: { width: 28, height: 28, borderRadius: 14, marginHorizontal: 8 },
  slimText: { flex: 1, color: "#FFF8E9", fontSize: 16, lineHeight: 21, fontFamily: serif },
  slimEyebrow: { color: "#D9B974", fontSize: 11, letterSpacing: 1.2, fontWeight: "600", fontFamily: "System" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#C9A45C66",
    backgroundColor: "#FFF8E914",
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#C9A45C26",
  },
  eyebrow: { color: "#D9B974", fontSize: 11, letterSpacing: 1.4, fontWeight: "600" },
  title: { color: "#FFF8E9", fontSize: 17, lineHeight: 22, fontFamily: serif },
});
