import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Language } from "../lib/content";
import { getItem, setItem } from "../lib/storage";
import { colors, serif } from "./quiet-ui";

// The iPhone has a "Daily verse" Home Screen widget, but apps cannot add a
// widget themselves, so this card shows how. In Profile it is always there;
// after a reading it is offered once, and "Got it" hides it for good.
const WORDS: Record<
  Language,
  { title: string; how: string; hide: string; steps: string[] }
> = {
  en: {
    title: "Add today's verse to your Home Screen",
    how: "Show me how",
    hide: "Got it",
    steps: [
      "Touch and hold an empty spot on your Home Screen until the apps jiggle.",
      "Tap Edit or + in the top corner, then Add Widget.",
      "Search for Grace & Gather, choose “Daily verse” and tap Add Widget.",
    ],
  },
  pt: {
    title: "Coloque o versículo do dia na sua Tela de Início",
    how: "Mostrar como",
    hide: "Entendi",
    steps: [
      "Toque e segure um espaço vazio da Tela de Início até os apps tremerem.",
      "Toque em Editar ou + no canto superior e depois em Adicionar Widget.",
      "Procure Grace & Gather, escolha “Versículo do dia” e toque em Adicionar Widget.",
    ],
  },
  es: {
    title: "Pon el versículo del día en tu pantalla de inicio",
    how: "Muéstrame cómo",
    hide: "Entendido",
    steps: [
      "Mantén pulsado un espacio vacío de la pantalla de inicio hasta que las apps se muevan.",
      "Toca Editar o + en la esquina superior y luego Añadir widget.",
      "Busca Grace & Gather, elige “Versículo del día” y toca Añadir widget.",
    ],
  },
  ru: {
    title: "Стих дня на экране «Домой»",
    how: "Как добавить",
    hide: "Понятно",
    steps: [
      "Нажмите и удерживайте пустое место на экране «Домой», пока значки не начнут покачиваться.",
      "Нажмите «Изменить» или «+» в верхнем углу, затем «Добавить виджет».",
      "Найдите Grace & Gather, выберите «Стих дня» и нажмите «Добавить виджет».",
    ],
  },
};
const KEY = "widget-tip-dismissed";

export function widgetTipCopy(language: Language) {
  return WORDS[language] ?? WORDS.en;
}

export default function WidgetTip({
  language,
  once = false,
  showOnWeb = false,
}: {
  language: Language;
  once?: boolean;
  showOnWeb?: boolean;
}) {
  const words = widgetTipCopy(language);
  const [open, setOpen] = useState(false);
  // The one-time version waits until we know it was not dismissed before.
  const [hidden, setHidden] = useState(once);
  useEffect(() => {
    if (!once) return;
    let active = true;
    void getItem(KEY)
      .then((v) => {
        if (active) setHidden(v === "yes");
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [once]);
  if (
    (Platform.OS !== "ios" && !(showOnWeb && Platform.OS === "web")) ||
    hidden
  )
    return null;
  return (
    <View style={s.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={s.row}
      >
        <Ionicons
          name="phone-portrait-outline"
          size={22}
          color={colors.goldInk}
        />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title}>{words.title}</Text>
          <Text style={s.how}>{words.how}</Text>
        </View>
        <Ionicons
          name={open ? "chevron-up" : "chevron-down"}
          size={18}
          color={colors.goldInk}
        />
      </Pressable>
      {open && (
        <View style={s.steps}>
          {words.steps.map((step, i) => (
            <View key={i} style={s.step}>
              <Text style={s.number}>{i + 1}</Text>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </View>
      )}
      {once && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setHidden(true);
            void setItem(KEY, "yes").catch(() => {});
          }}
          style={s.hide}
        >
          <Text style={s.how}>{words.hide}</Text>
        </Pressable>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: "#C9A45C55",
    borderRadius: 18,
    padding: 14,
    gap: 10,
    backgroundColor: "#FFF8E90D",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 44 },
  title: { color: colors.ink, fontFamily: serif, fontSize: 17, lineHeight: 23 },
  how: { color: colors.goldInk, fontSize: 13, fontWeight: "600" },
  steps: { gap: 10, paddingLeft: 4 },
  step: { flexDirection: "row", gap: 10 },
  number: { color: colors.goldInk, fontSize: 14, fontWeight: "700", width: 16 },
  stepText: { color: colors.ink, fontSize: 15, lineHeight: 22, flex: 1 },
  hide: {
    alignSelf: "flex-end",
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
});
