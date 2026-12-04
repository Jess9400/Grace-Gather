import { useCallback, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import { colors, serif } from "./quiet-ui";
import WeekArt from "./WeekArt";
import WeekCandles from "./WeekCandles";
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


// On the Gather tab, under its opening sentence: this week's group. Before
// you join it is an invitation; afterwards it is your group, with its candles
// and today's question. Nothing shows in a language without questions yet,
// or when the server cannot be reached.
export default function WeekCard({ fallback = null }: { fallback?: ReactNode }) {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  const [state, setState] = useState<WeekState | null>(null);
  const [failed, setFailed] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!lang) return;
      let active = true;
      void weekCommand<WeekState>("state", { language: lang })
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
    }, [lang]),
  );
  if (!lang) return null;
  if (!state) return failed ? <>{fallback}</> : null;
  const mine = state.mine && !state.mine.ended ? state.mine : null;
  const topic = weekTopic(mine?.topic ?? weekTopicIds[0], lang);
  if (!topic) return null;
  const open = () => router.push("/week");

  if (mine?.status === "open") {
    const day = weekDayNumber(mine.startsOn);
    const question = mine.week > 1 ? weekCopy(lang, "openWeek") : topic.days[day - 1].question;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${weekCopy(lang, "yourGroup")}. ${weekCopy(lang, "day", { n: day })}. ${question}`}
        onPress={open}
        style={({ pressed }) => [s.card, s.mine, pressed && { opacity: 0.85 }]}
      >
        <WeekCandles lit={day} small />
        <Text style={s.eyebrow}>
          {`${weekCopy(lang, "yourGroup")} · ${weekCopy(lang, "day", { n: day })}`.toUpperCase()}
        </Text>
        <Text style={s.question}>{question}</Text>
        <View style={s.row}>
          <Text style={s.note}>
            {topic.title}
            {seen !== null && weekHasNew(mine, seen) && <Text style={s.fresh}>{`  ·  ${weekCopy(lang, "newAnswers")}`}</Text>}
          </Text>
          <View style={s.button}>
            <Text style={s.buttonText}>{weekCopy(lang, "open")}</Text>
          </View>
        </View>
      </Pressable>
    );
  }

  const count = mine ? mine.count : (state.forming[topic.id]?.count ?? 0);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${weekCopy(lang, "eyebrow")}. ${topic.title}. ${weekFormingLine(lang, count)}`}
      onPress={open}
      style={({ pressed }) => [s.card, pressed && { opacity: 0.85 }]}
    >
      {/* The church picture, with its cross above the words. */}
      <WeekArt tradition={profile.tradition} crossAt={70} style={s.art}>
        <View style={s.veilTop} />
        <View style={s.veil}>
          <Text style={s.eyebrow}>
            {`${weekCopy(lang, "eyebrow")} · ${weekCopy(lang, "opensMonday")}`.toUpperCase()}
          </Text>
          <Text style={s.title}>{topic.title}</Text>
          <View style={s.row}>
            <Text style={s.note}>
              {mine ? weekCopy(lang, "youreIn") + " " : ""}
              {weekFormingLine(lang, count)}
            </Text>
            <View style={s.button}>
              <Text style={s.buttonText}>
                {weekCopy(lang, mine ? "open" : count > 0 ? "join" : "joinFirst")}
              </Text>
            </View>
          </View>
        </View>
      </WeekArt>
    </Pressable>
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
  art: { minHeight: 270, justifyContent: "flex-end" },
  veilTop: { flex: 1 },
  // Dark enough for the words, light enough that the church shows through.
  veil: { padding: 18, gap: 8, backgroundColor: "#1B1612B8" },
  eyebrow: { color: colors.goldInk, fontSize: 11.5, letterSpacing: 2, fontWeight: "600" },
  title: { color: "#FFF8E9", fontFamily: serif, fontSize: 28, lineHeight: 33 },
  question: { color: "#FFF8E9", fontFamily: serif, fontSize: 23, lineHeight: 29 },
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
