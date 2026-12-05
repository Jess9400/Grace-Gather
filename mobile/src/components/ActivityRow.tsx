import type { ComponentProps } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./quiet-ui";
import EventTypeTag from "./EventTypeTag";

export function ActivityRow({
  icon, title, eyebrow, typeLabel, detail, progress, disabled = false, onPress,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  eyebrow?: string;
  typeLabel?: string;
  detail?: string;
  progress?: number;
  disabled?: boolean;
  onPress: () => void;
}) {
  const readingPlan = progress !== undefined;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[typeLabel, eyebrow, title, detail].filter(Boolean).join(". ")}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        readingPlan && styles.readingPlan,
        (disabled || pressed) && { opacity: disabled ? 0.45 : 0.75 },
      ]}
    >
      <View style={[styles.icon, readingPlan && styles.planIcon]}>
        <Ionicons name={icon} size={readingPlan ? 24 : 21} color={colors.goldInk} accessible={false} />
      </View>
      <View style={styles.text}>
        {!!(typeLabel || eyebrow) && (
          <View style={styles.metadata}>
            {typeLabel && <EventTypeTag label={typeLabel} />}
            {eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
          </View>
        )}
        <Text style={styles.title}>{title}</Text>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
        {readingPlan && (
          <View style={styles.track} accessible={false}>
            <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, progress))}%` }]} />
          </View>
        )}
      </View>
      <View style={[styles.arrow, readingPlan && styles.planArrow]}>
        <Ionicons name="arrow-forward" size={18} color={colors.paper} accessible={false} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 80,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  readingPlan: { gap: 14, padding: 16 },
  icon: {
    width: 44,
    height: 52,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.pale,
    borderWidth: 1,
    borderColor: "#C9A45C59",
  },
  planIcon: { width: 54, height: 68 },
  text: { flex: 1 },
  metadata: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  eyebrow: { flexShrink: 1, color: colors.goldInk, fontSize: 13, letterSpacing: 0.5 },
  title: { color: colors.ink, fontSize: 17, fontWeight: "600" },
  detail: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  arrow: {
    width: 36,
    height: 36,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.green,
  },
  planArrow: { width: 40, height: 40 },
  track: {
    height: 4,
    marginTop: 6,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: "#F4EBDA1F",
  },
  fill: { height: 4, backgroundColor: colors.gold },
});
