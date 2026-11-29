import { Pressable, StyleSheet, Text, View } from "react-native";
import AdventWreath from "./AdventWreath";
import { serif } from "./quiet-ui";
import type { Language } from "../lib/content";
import { pluralForm } from "../lib/plural";

// Home during Advent: the wreath with this week's candles lit, the week's
// name and the days to Christmas. Shown from the first Sunday of Advent to
// Christmas Eve for Western traditions (Orthodox churches keep the Nativity
// Fast and see none of this). It needs no approval: it is decoration and a
// date. When the daily readings are open, tapping it opens today's.
const words: Record<Language, { advent: string; days: string[]; eve: string }> = {
  en: { advent: "Advent · Week {n}", days: ["{n} day to Christmas", "{n} days to Christmas"], eve: "Christmas Eve" },
  pt: { advent: "Advento · Semana {n}", days: ["Falta {n} dia para o Natal", "Faltam {n} dias para o Natal"], eve: "Véspera de Natal" },
  es: { advent: "Adviento · Semana {n}", days: ["Falta {n} día para Navidad", "Faltan {n} días para Navidad"], eve: "Nochebuena" },
  ru: { advent: "Адвент · Неделя {n}", days: ["До Рождества {n} день", "До Рождества {n} дня", "До Рождества {n} дней"], eve: "Сочельник" },
};
export function daysToChristmas(now: Date) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const christmas = new Date(now.getFullYear(), 11, 25);
  return Math.round((christmas.getTime() - today.getTime()) / 86400000);
}

export default function AdventBanner({
  week,
  weekName,
  rose,
  language,
  now,
  today,
  onPress,
}: {
  week: number;
  weekName: string;
  rose: boolean;
  language: Language;
  now: Date;
  // "Read today's word", once the daily readings are open.
  today?: string;
  onPress?: () => void;
}) {
  if (week < 1) return null;
  const w = words[language] ?? words.en;
  const days = daysToChristmas(now);
  const countdown =
    days === 1 && now.getMonth() === 11 && now.getDate() === 24
      ? w.eve
      : pluralForm(language, days, w.days).replace("{n}", String(days));
  const label = w.advent.replace("{n}", String(week)).toUpperCase();
  const content = (
    <View style={s.row}>
      <AdventWreath week={week} rose={rose && week >= 3} width={92} />
      <View style={{ flexShrink: 1 }}>
        <Text style={s.eyebrow}>{label}</Text>
        <Text style={s.week}>{weekName}</Text>
        <Text style={s.countdown}>{countdown}</Text>
        {!!today && <Text style={s.today}>{today} ›</Text>}
      </View>
    </View>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, weekName, countdown, today].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [s.wrap, pressed && { opacity: 0.85 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={`${label}. ${weekName}. ${countdown}`} style={s.wrap}>
      {content}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: {
    alignSelf: "flex-start",
    paddingRight: 16,
    paddingLeft: 6,
    paddingVertical: 4,
    borderRadius: 22,
    backgroundColor: "rgba(18, 14, 11, 0.55)",
    borderWidth: 1,
    borderColor: "rgba(201, 164, 92, 0.35)",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  eyebrow: { color: "#E6CE99", fontSize: 11, letterSpacing: 1.6, fontWeight: "600" },
  week: { color: "#FFF8E9", fontFamily: serif, fontSize: 22, lineHeight: 27 },
  countdown: { color: "#E9DCC6", fontSize: 12.5 },
  today: { color: "#E6CE99", fontSize: 12.5, fontWeight: "600", marginTop: 2 },
});
