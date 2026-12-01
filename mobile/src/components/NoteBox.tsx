import type { ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { colors } from "./quiet-ui";

/** A study note sits in its own box, so it is clear where it starts and ends. */
export function NoteBox({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[s.box, style]}>{children}</View>;
}

/** Who wrote a shared note or comment: their initial in a gold ring, then the name. */
export function NoteAuthor({
  name,
  detail,
  small = false,
}: {
  name: string;
  detail?: string;
  small?: boolean;
}) {
  const initial = (Array.from(name.trim())[0] ?? "·").toUpperCase();
  return (
    <View style={s.author}>
      <View
        style={[s.initial, small && s.initialSmall]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Text style={[s.initialText, small && s.initialTextSmall]}>
          {initial}
        </Text>
      </View>
      <View style={s.who}>
        <Text style={[s.name, small && s.nameSmall]} numberOfLines={1}>
          {name}
        </Text>
        {!!detail && (
          <Text style={s.detail} numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: {
    backgroundColor: colors.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 16,
    gap: 10,
  },
  author: { flexDirection: "row", alignItems: "center", gap: 10 },
  initial: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  initialSmall: { width: 28, height: 28, borderRadius: 14 },
  initialText: { color: colors.goldInk, fontSize: 15, fontWeight: "600" },
  initialTextSmall: { fontSize: 12 },
  who: { flex: 1, minWidth: 0, gap: 1 },
  name: { color: colors.ink, fontSize: 16, fontWeight: "600" },
  nameSmall: { fontSize: 14 },
  detail: { color: colors.goldInk, fontSize: 14 },
});
