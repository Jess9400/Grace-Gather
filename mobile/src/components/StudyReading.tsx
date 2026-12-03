import { useState } from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LetterSurface, letter, serif } from "./quiet-ui";
import type { ReadingVerse } from "../lib/bible";
import type { StudyChapter } from "../lib/chapter-study";
import type { Language } from "../lib/content";
import copy from "../lib/chapter-study-copy.json";

/** Both scopes share the paper reading surface; a long chapter stays compact. */
export default function StudyReading({
  verse,
  chapter,
  language,
}: {
  verse: ReadingVerse;
  chapter?: StudyChapter;
  language: Language;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = chapter
    ? chapter.verses.slice(0, expanded ? undefined : 4)
    : [verse];
  const c = copy[language];
  return (
    <LetterSurface>
      <View style={s.paper}>
        <Text style={s.reference}>{chapter?.reference ?? verse.reference}</Text>
        <Text selectable style={s.scripture}>
          {rows.map((row, index) => (
            <Text key={row.id}>
              {index > 0 ? " " : ""}
              {chapter && (
                <Text style={s.number}>{row.id.split(".").pop()} </Text>
              )}
              {row.text}
            </Text>
          ))}
        </Text>
        {chapter && chapter.verses.length > 4 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={s.more}
          >
            <Text style={s.label}>
              {expanded
                ? c.showLess
                : c.showAll.replace("{count}", String(chapter.verses.length))}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={letter.gold}
            />
          </Pressable>
        )}
        <Text style={s.edition}>{verse.editionName}</Text>
      </View>
    </LetterSurface>
  );
}
const s = StyleSheet.create({
  paper: {
    padding: 24,
    gap: 16,
    backgroundColor: letter.paper,
    borderRadius: 24,
  },
  reference: { color: letter.gold, fontSize: 14, fontWeight: "600" },
  scripture: {
    color: letter.ink,
    fontFamily: serif,
    fontSize: 24,
    lineHeight: 38,
  },
  number: { color: letter.gold, fontSize: 14, fontFamily: undefined },
  edition: { color: letter.muted, fontSize: 12, lineHeight: 19 },
  more: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  label: { color: letter.gold, fontSize: 15, fontWeight: "600" },
});
