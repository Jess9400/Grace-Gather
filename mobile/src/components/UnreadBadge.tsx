import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import type { ComponentProps } from "react";
import type { Language } from "../lib/content";
import { interfaceCopy } from "../lib/interface-copy";
import { colors } from "./quiet-ui";

export function unreadLabel(language: Language, count: number) {
  return `${interfaceCopy(language, "Unread")} · ${count.toLocaleString(language)}`;
}

/** A conversation carries the full label. Its tab only needs the count. */
export default function UnreadBadge({ count, language, compact = false }: {
  count: number;
  language: Language;
  compact?: boolean;
}) {
  if (!(count > 0)) return null;
  return (
    <StatusBadge
      label={compact ? count.toLocaleString(language) : unreadLabel(language, count)}
      icon={compact ? undefined : "chatbubble"}
      compact={compact}
    />
  );
}

export function StatusBadge({ label, icon, compact = false }: {
  label: string;
  icon?: ComponentProps<typeof Ionicons>["name"];
  compact?: boolean;
}) {
  return (
    <View style={[s.badge, compact && s.compact]}>
      {icon && <Ionicons name={icon} size={13} color={colors.paper} accessible={false} />}
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  badge: {
    minHeight: 26,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.goldInk,
  },
  compact: { minHeight: 21, minWidth: 21, paddingHorizontal: 6, paddingVertical: 2 },
  label: { color: colors.paper, fontSize: 13, fontWeight: "700", flexShrink: 1 },
});
