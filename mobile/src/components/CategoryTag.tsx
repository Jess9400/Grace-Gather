import type { ComponentProps } from "react";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { colors } from "./quiet-ui";

export default function CategoryTag({ label, icon }: {
  label: string;
  icon?: ComponentProps<typeof Ionicons>["name"];
}) {
  return (
    <View style={s.tag}>
      {icon && <Ionicons name={icon} size={12} color={colors.goldInk} accessible={false} />}
      <Text style={s.label}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    flexShrink: 1,
    maxWidth: "100%",
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  label: { color: colors.goldInk, flexShrink: 1, fontSize: 12, lineHeight: 17, fontWeight: "600" },
});
