import type { Language } from "../lib/content";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useApp } from "../lib/state";
import {
  adventDayFor,
  adventFraming,
  adventText,
  adventToday,
  weekName,
} from "../lib/advent";
import { adventCopy, daysToChristmas } from "../lib/advent-copy";
import { christmasMoment } from "../lib/christmas-season";
import { serif } from "./quiet-ui";
import AdventWreath from "./AdventWreath";
import OneLine from "./OneLine";
import { adventWeekFor } from "../lib/church-calendar";
import advent from "../lib/advent-2026.json";

const TREE = require("../../assets/season/christmas-tree.png");
// The last reading (Christmas Day, John 1:14), reopened while Orthodox
// readers wait for 7 January.
const CHRISTMAS_READING = advent.days[advent.days.length - 1].date;

function Tree({ slim = false }: { slim?: boolean }) {
  return (
    <Image
      source={TREE}
      style={slim ? { width: 44, height: 33 } : { width: 52, height: 39 }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** Whether Home has a season line today (a reading, or a Christmas-season greeting). */
export function seasonLineShown(profile: Parameters<typeof adventFraming>[0] & { language: Language }, now = new Date()) {
  return (
    !!adventToday(profile.language, now) ||
    !!christmasMoment(adventFraming(profile) === "orthodox", now)
  );
}

// On Home through the Christmas season, in one line above the prompt:
// - 1–25 December: today's reading. Western readers see the Advent wreath
//   with this week's candles; Orthodox readers, and everyone on Christmas
//   Day, see a Christmas tree.
// - After the readings: a New Year blessing on 1 January for everyone, and
//   the Magi on 6 January, and for Orthodox readers a countdown to 7 January
//   and the Christmas greeting.
// Readings show only once approved and in a language already written.
// `slim` is one short row, used when Home also shows a group line beneath it,
// so the two together take no more room than this line alone.
export default function AdventCard({ onOpen, slim = false }: { onOpen?: () => void; slim?: boolean }) {
  const { profile } = useApp();
  const lang = profile.language;
  const now = new Date();
  const orthodox = adventFraming(profile) === "orthodox";
  const today = adventToday(lang, now);
  const words = (eyebrow: string, title: string, short = eyebrow) =>
    slim ? (
      <Text style={s.slimText} numberOfLines={1}>
        <Text style={s.slimEyebrow}>{short.toUpperCase()}  </Text>
        {title}
      </Text>
    ) : (
      <View style={{ flex: 1, gap: 2 }}>
        {/* One line each, with every word kept: "BEFORE CHRISTMAS · DAY 8"
            and the title are set a little smaller on a narrow phone or in a
            longer language rather than wrapped or shortened. Only a title
            too long for one line even at its smallest takes a second. */}
        <View style={{ flexDirection: "row" }}>
          <OneLine text={eyebrow.toUpperCase()} style={s.eyebrow} size={11} spacing={1} smallest={7} />
        </View>
        <View style={{ flexDirection: "row" }}>
          <OneLine text={title} style={s.title} size={17} spacing={0} smallest={12.5} letter={0.5} wrapIfCramped wrapSize={15} />
        </View>
      </View>
    );
  const frame = slim ? s.slim : s.card;
  if (!today) {
    const moment = christmasMoment(orthodox, now);
    if (!moment) return null;
    const greetings = {
      newYear: ["newYear", "newYearBlessing", "newYearQuestion"],
      epiphany: ["epiphany", "epiphanyTitle", "epiphanyQuestion"],
      christmasJan7: ["christmasDay", "christmasGreeting", "christmasQuestion"],
    } as const;
    const line =
      moment.kind === "comingJan7"
        ? {
            eyebrow: adventCopy(lang, "christmasJan7"),
            title: daysToChristmas(lang, moment.days),
            question: null,
          }
        : {
            eyebrow: adventCopy(lang, greetings[moment.kind][0]),
            title: adventCopy(lang, greetings[moment.kind][1]),
            question: adventCopy(lang, greetings[moment.kind][2]),
          };
    // The countdown reopens the Christmas reading where it is written;
    // the greetings open the journal with a question.
    const reading =
      moment.kind === "comingJan7" && adventDayFor(CHRISTMAS_READING, lang, now)
        ? CHRISTMAS_READING
        : null;
    const open = line.question
      ? () => router.push({ pathname: "/(tabs)/diary", params: { question: line.question } })
      : reading
        ? () => router.push({ pathname: "/advent", params: { date: reading } })
        : null;
    const body = (
      <>
        <Tree slim={slim} />
        {words(line.eyebrow, line.title)}
        {open && <Ionicons name="chevron-forward" size={18} color="#E6CE99" />}
      </>
    );
    return open ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${line.eyebrow}. ${line.title}.`}
        onPress={() => {
          onOpen?.();
          open();
        }}
        style={({ pressed }) => [frame, pressed && { opacity: 0.8 }]}
      >
        {body}
      </Pressable>
    ) : (
      <View accessible accessibilityLabel={`${line.eyebrow}. ${line.title}.`} style={frame}>
        {body}
      </View>
    );
  }
  const text = adventText(today.day, lang);
  // Western Advent: the wreath with this week's candles lit (the rose candle
  // for Catholic readers from Gaudete week).
  const week = orthodox ? 0 : adventWeekFor(profile, now);
  const eyebrow = [
    orthodox ? adventCopy(lang, "beforeChristmas") : adventCopy(lang, "advent"),
    adventCopy(lang, "day").replace("{n}", String(today.number)),
    orthodox ? null : weekName(today.day.week, lang),
  ]
    .filter(Boolean)
    .join(" · ")
    .toUpperCase();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow}. ${text.title}. ${adventCopy(lang, "read")}`}
      onPress={() => {
        onOpen?.();
        router.push("/advent");
      }}
      style={({ pressed }) => [frame, pressed && { opacity: 0.8 }]}
    >
      {week > 0 ? (
        <AdventWreath week={week} rose={adventFraming(profile) === "catholic" && week >= 3} width={slim ? 44 : 52} />
      ) : (
        <Tree slim={slim} />
      )}
      {words(eyebrow, text.title, adventCopy(lang, "day").replace("{n}", String(today.number)))}
      <Ionicons name="chevron-forward" size={18} color="#E6CE99" />
    </Pressable>
  );
}
const s = StyleSheet.create({
  slim: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 12 },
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
  eyebrow: { color: "#D9B974", fontSize: 11, letterSpacing: 1, fontWeight: "600" },
  title: { color: "#FFF8E9", fontSize: 17, lineHeight: 22, fontFamily: serif },
});
