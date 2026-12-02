import type { ReactNode } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors, serif } from "./quiet-ui";

const icons = [
  "book-outline",
  "leaf-outline",
  "flame-outline",
  "heart-outline",
] as const;

/** One calm reading surface; decoration never sits behind the words. */
export default function DevotionalStage({
  title,
  step,
  children,
}: {
  title: string;
  step: number;
  children: ReactNode;
}) {
  return (
    <View style={s.stage}>
      <View style={s.header}>
        <View style={s.heading}>
          <Ionicons
            name={icons[step] ?? icons[0]}
            size={22}
            color={colors.goldInk}
            accessible={false}
          />
          <Text accessibilityRole="header" style={s.title}>
            {title}
          </Text>
        </View>
        <View
          style={s.art}
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Image
            source={require("../../assets/journal/cloud-books-compact.png")}
            resizeMode="contain"
            style={[s.books, step % 2 === 1 && s.stacked]}
            accessible={false}
          />
        </View>
      </View>
      <View style={s.content}>{children}</View>
    </View>
  );
}
const s = StyleSheet.create({
  stage: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 22,
    gap: 24,
    borderWidth: 1,
    borderColor: colors.line,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  heading: { flex: 1, gap: 10 },
  title: { fontFamily: serif, color: colors.ink, fontSize: 32, lineHeight: 39 },
  art: { width: 94, height: 75, overflow: "hidden" },
  books: { position: "absolute", width: 340, height: 170, left: 0, top: -45 },
  stacked: { left: -242 },
  content: { gap: 20 },
});
