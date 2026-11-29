import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useApp } from "../lib/state";
import { adventFraming, adventText, adventToday, weekName } from "../lib/advent";
import { adventCopy } from "../lib/advent-copy";
import { serif } from "./quiet-ui";
import AdventWreath from "./AdventWreath";
import { adventWeekFor } from "../lib/church-calendar";

// On Home during Advent: today's reading, one tap away. Nothing shows outside
// 1–25 December, before the founders approve the text, or in a language that
// is not written yet.
export default function AdventCard({ onOpen }: { onOpen?: () => void }) {
  const { profile } = useApp();
  const today = adventToday(profile.language);
  if (!today) return null;
  const lang = profile.language;
  const text = adventText(today.day, lang);
  const orthodox = adventFraming(profile) === "orthodox";
  // Western Advent: the wreath with this week's candles lit (the rose candle
  // for Catholic readers from Gaudete week). Orthodox readers keep the flame.
  const week = orthodox ? 0 : adventWeekFor(profile, new Date());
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
      style={({ pressed }) => [s.card, pressed && { opacity: 0.8 }]}
    >
      {week > 0 ? (
        <AdventWreath week={week} rose={adventFraming(profile) === "catholic" && week >= 3} width={64} />
      ) : (
        <View style={s.candle} importantForAccessibility="no" accessibilityElementsHidden>
          <Ionicons name="flame" size={18} color="#F2C478" />
        </View>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={s.eyebrow}>{eyebrow}</Text>
        <Text style={s.title}>{text.title}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#E6CE99" />
    </Pressable>
  );
}
const s = StyleSheet.create({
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
  candle: {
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
