import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./community-ui";

type DiscoverAction = {
  title: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  emphasis?: boolean;
};

export default function DiscoverActions({ actions }: { actions: DiscoverAction[] }) {
  return (
    <View style={styles.row}>
      {actions.map(({ title, icon, onPress, emphasis }) => (
        <Pressable
          key={title}
          accessibilityRole="button"
          accessibilityLabel={title}
          onPress={onPress}
          style={({ pressed }) => [
            styles.action,
            emphasis && styles.emphasized,
            pressed && styles.pressed,
          ]}
        >
          <Ionicons name={icon} size={17} color={colors.goldInk} accessible={false} />
          <Text style={styles.title}>{title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  action: {
    minHeight: 44,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  emphasized: { backgroundColor: colors.pale },
  pressed: { opacity: 0.68 },
  title: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    color: colors.ink,
  },
});
