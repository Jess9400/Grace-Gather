import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { Language } from "../lib/content";
import { SHORTCUTS, type Adaptive, type Shortcut } from "../lib/adaptive";

// EXPLORATION (branch explore/adaptive, not for main).

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
const ICONS: Record<Shortcut, Icon> = {
  pray: "hand-heart-outline",
  candle: "candle",
  stories: "book-open-variant",
  unburden: "heart-outline",
  bible: "book-cross",
  gather: "account-group-outline",
};
const NAMES: Record<Shortcut, Record<Language, string>> = {
  pray: { en: "Pray", pt: "Orar", es: "Orar", ru: "Молитвы" },
  candle: { en: "Candle", pt: "Vela", es: "Vela", ru: "Свеча" },
  stories: { en: "Stories", pt: "Histórias", es: "Historias", ru: "Истории" },
  unburden: { en: "Unburden", pt: "Desabafar", es: "Desahogo", ru: "Исповедь" },
  bible: { en: "Bible", pt: "Bíblia", es: "Biblia", ru: "Библия" },
  gather: { en: "Gather", pt: "Encontros", es: "Encuentros", ru: "Общение" },
};
const WORDS: Record<Language, { title: string; hint: string; season: string; explore: string; done: string; reset: string; hold: string }> = {
  en: { title: "Make this yours", hint: "Tap to add or remove. Up to four.", season: "Today’s line", explore: "Explore the church", done: "Done", reset: "Reset", hold: "Hold to make this yours" },
  pt: { title: "Deixe do seu jeito", hint: "Toque para pôr ou tirar. Até quatro.", season: "Linha do dia", explore: "Explorar a igreja", done: "Pronto", reset: "Restaurar", hold: "Segure para deixar do seu jeito" },
  es: { title: "Hazlo tuyo", hint: "Toca para añadir o quitar. Hasta cuatro.", season: "Línea del día", explore: "Explorar la iglesia", done: "Listo", reset: "Restablecer", hold: "Mantén pulsado para hacerlo tuyo" },
  ru: { title: "Настройте под себя", hint: "Нажмите, чтобы добавить или убрать. До четырёх.", season: "Строка дня", explore: "Осмотреть церковь", done: "Готово", reset: "Сбросить", hold: "Удерживайте, чтобы настроить" },
};
export const holdHint = (language: Language) => (WORDS[language] ?? WORDS.en).hold;
const MOST = 4;

/** The round shortcuts as they sit on the Home card. */
export function HomeShortcuts({
  shortcuts, language, onOpen,
}: { shortcuts: Shortcut[]; language: Language; onOpen: (shortcut: Shortcut) => void }) {
  if (!shortcuts.length) return null;
  return (
    <View style={[s.row, shortcuts.length > 3 && { gap: 14 }]}>
      {shortcuts.map((key) => (
        <Pressable key={key} accessibilityRole="button" accessibilityLabel={NAMES[key][language]}
          onPress={() => onOpen(key)} style={({ pressed }) => [s.item, pressed && { opacity: 0.75 }]}>
          <View style={s.circle}><MaterialCommunityIcons name={ICONS[key]} size={21} color="#F2DDB3" /></View>
          <Text style={s.label} numberOfLines={1}>{NAMES[key][language]}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Shown in place of the card's contents while the person arranges it. */
export default function HomeCardEditor({
  value, language, allowed, onChange, onDone,
}: {
  value: Adaptive;
  language: Language;
  /** Shortcuts this person's church offers (no candle in a Protestant one). */
  allowed: Shortcut[];
  onChange: (patch: Partial<Adaptive>) => void;
  onDone: () => void;
}) {
  const t = WORDS[language] ?? WORDS.en;
  const toggle = (key: Shortcut) => {
    const on = value.shortcuts.includes(key);
    if (!on && value.shortcuts.length >= MOST) return;
    onChange({ shortcuts: on ? value.shortcuts.filter((k) => k !== key) : [...value.shortcuts, key] });
  };
  const line = (label: string, on: boolean, flip: () => void) => (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={flip} style={s.line}>
      <Text style={s.lineText}>{label}</Text>
      <Ionicons name={on ? "checkmark-circle" : "ellipse-outline"} size={22} color={on ? "#F1E4CB" : "#B7A993"} />
    </Pressable>
  );
  return (
    <View style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={s.title}>{t.title}</Text>
      <Text style={s.hint}>{t.hint}</Text>
      <View style={s.grid}>
        {SHORTCUTS.filter((key) => allowed.includes(key)).map((key) => {
          const on = value.shortcuts.includes(key);
          const full = !on && value.shortcuts.length >= MOST;
          return (
            <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: full }}
              accessibilityLabel={NAMES[key][language]} onPress={() => toggle(key)}
              style={[s.item, s.gridItem, full && { opacity: 0.35 }]}>
              <View style={[s.circle, on && s.circleOn]}>
                <MaterialCommunityIcons name={ICONS[key]} size={21} color={on ? "#1B1612" : "#F2DDB3"} />
              </View>
              <Text style={s.label} numberOfLines={1}>{NAMES[key][language]}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.lines}>
        {line(t.season, value.seasonLine, () => onChange({ seasonLine: !value.seasonLine }))}
        {line(t.explore, value.exploreLine, () => onChange({ exploreLine: !value.exploreLine }))}
      </View>
      <Pressable accessibilityRole="button" onPress={onDone} style={s.done}>
        <Text style={s.doneText}>{t.done}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => onChange({ shortcuts: ["pray", "candle"].filter((k) => allowed.includes(k as Shortcut)) as Shortcut[], seasonLine: true, exploreLine: true })} style={s.reset}>
        <Text style={s.resetText}>{t.reset}</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "center", gap: 28, paddingTop: 12, marginTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E8BD8566" },
  item: { alignItems: "center", gap: 6, minWidth: 64, minHeight: 44 },
  circle: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: "#C9A45C99", backgroundColor: "#1B161240", alignItems: "center", justifyContent: "center" },
  circleOn: { backgroundColor: "#F1E4CB", borderColor: "#F1E4CB" },
  label: { fontSize: 13, color: "#FFF8E9" },
  title: { fontFamily: "Georgia", fontSize: 22, lineHeight: 28, color: "#FFFCF3", textAlign: "center" },
  hint: { fontSize: 13, color: "#E6D5BD", textAlign: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", rowGap: 12 },
  gridItem: { width: "33.3%" },
  lines: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "#E8BD8566" },
  line: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#E8BD8533" },
  lineText: { fontSize: 15, color: "#FFF8E9" },
  done: { minHeight: 48, borderRadius: 24, backgroundColor: "#F1E4CB", alignItems: "center", justifyContent: "center" },
  doneText: { fontSize: 16, fontWeight: "600", color: "#1B1612" },
  reset: { minHeight: 36, alignItems: "center", justifyContent: "center" },
  resetText: { fontSize: 13, color: "#E6CE99" },
});
