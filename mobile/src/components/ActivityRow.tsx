import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "./quiet-ui";
import OneLine from "./OneLine";

export function ActivityRow({
  icon, title, eyebrow, detail, progress, accessory, disabled = false, onPress,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  title: string;
  eyebrow?: string;
  detail?: string;
  progress?: number;
  accessory?: ReactNode;
  disabled?: boolean;
  onPress?: () => void;
}) {
  const readingPlan = progress !== undefined;

  const content = (
    <>
      <View style={[styles.icon, readingPlan && styles.planIcon]}>
        <Ionicons name={icon} size={readingPlan ? 24 : 21} color={colors.goldInk} accessible={false} />
      </View>
      <View style={styles.text}>
        {!!eyebrow && <Text style={styles.eyebrow}>{eyebrow}</Text>}
        {/* "My confessions & comfort" fits its row instead of leaving one word below. */}
        <View style={{ flexDirection: "row" }}>
          <OneLine text={title} style={styles.title} size={17} spacing={0} smallest={14} letter={0.58} wrapIfCramped />
        </View>
        {!!detail && <Text style={styles.detail}>{detail}</Text>}
        {readingPlan && (
          <View style={styles.track} accessible={false}>
            <View style={[styles.fill, { width: `${Math.min(100, Math.max(0, progress))}%` }]} />
          </View>
        )}
      </View>
      {onPress && (
        <View style={[styles.arrow, readingPlan && styles.planArrow]}>
          <Ionicons name="arrow-forward" size={18} color={colors.paper} accessible={false} />
        </View>
      )}
    </>
  );
  const label = [eyebrow, title, detail].filter(Boolean).join(". ");
  const row = onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        readingPlan && styles.readingPlan,
        (disabled || pressed) && { opacity: disabled ? 0.45 : 0.75 },
      ]}
    >
      {content}
    </Pressable>
  ) : (
    <View accessible accessibilityLabel={label} style={styles.row}>{content}</View>
  );
  return accessory ? (
    <View style={styles.withAccessory}>
      <View style={styles.main}>{row}</View>
      {accessory}
    </View>
  ) : row;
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
  withAccessory: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 4,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  main: { flex: 1, minWidth: 0 },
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
  eyebrow: { color: colors.goldInk, fontSize: 13, letterSpacing: 0.5 },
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
