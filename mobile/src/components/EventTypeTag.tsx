import { StyleSheet, Text } from "react-native";
import { colors } from "./quiet-ui";

export default function EventTypeTag({ label }: { label: string }) {
  return <Text style={s.tag}>{label}</Text>;
}

const s = StyleSheet.create({
  tag: {
    flexShrink: 1,
    color: colors.goldInk,
    backgroundColor: "#1B1612",
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
    fontSize: 12,
    fontWeight: "600",
  },
});
