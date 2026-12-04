import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./community-ui";
/** A visible way into private chats with friends. */
export function ChatsStrip({
  title,
  hint,
  onPress,
}: {
  title: string;
  hint: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      onPress={onPress}
      style={({ pressed }) => [styles.strip, { opacity: pressed ? 0.8 : 1 }]}
    >
      <View style={styles.stripIcon}>
        <Ionicons
          name="chatbubbles-outline"
          size={22}
          color={colors.ink}
          accessible={false}
        />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={styles.stripTitle}>{title}</Text>
        <Text style={styles.stripHint}>{hint}</Text>
      </View>
      <Ionicons
        name="chevron-forward"
        size={18}
        color={colors.muted}
        accessible={false}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.gold,
  },
  stripIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.pale,
  },
  stripTitle: { fontSize: 16, fontWeight: "600", color: colors.ink },
  stripHint: { fontSize: 13, lineHeight: 18, color: colors.muted },
});
