import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type LayoutChangeEvent,
} from "react-native";

export type ActionButtonProps = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  accessibilityRole?: "button" | "tab";
  compact?: boolean;
  icon?: ComponentProps<typeof Ionicons>["name"];
  selected?: boolean;
  onLayout?: (event: LayoutChangeEvent) => void;
};

type Palette = {
  fill: string;
  primaryInk: string;
  secondaryInk: string;
  line: string;
  compactFill: string;
  compactAccent: string;
};

/** Form buttons, compact actions, and choices share their shape and press states. */
export function ActionButton({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
  accessibilityLabel,
  accessibilityRole = "button",
  compact = false,
  icon,
  selected,
  onLayout,
  palette,
}: ActionButtonProps & { palette: Palette }) {
  const choice = selected !== undefined;
  const outlined = choice ? !selected : secondary;
  const ink = compact
    ? selected ? palette.compactAccent : palette.secondaryInk
    : outlined ? palette.secondaryInk : palette.primaryInk;
  const unavailable = disabled || loading;
  const webSelection = Platform.OS === "web" && choice && accessibilityRole === "button"
    ? { "aria-pressed": selected }
    : undefined;

  return (
    <Pressable
      {...webSelection}
      aria-busy={loading || undefined}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: unavailable, busy: loading, selected }}
      disabled={unavailable}
      onPress={onPress}
      onLayout={onLayout}
      style={({ pressed }) => [
        styles.button,
        choice && styles.choice,
        compact && styles.compact,
        compact ? {
          backgroundColor: palette.compactFill,
          borderColor: selected ? palette.compactAccent : palette.line,
        } : outlined
          ? { borderColor: palette.line }
          : { backgroundColor: palette.fill, borderColor: palette.fill },
        { opacity: loading ? 0.8 : disabled ? 0.45 : pressed ? (compact ? 0.68 : 0.75) : 1 },
      ]}
    >
      {loading ? (
        <ActivityIndicator accessible={false} size="small" color={ink} />
      ) : icon && (
        <Ionicons accessible={false} name={icon} size={compact ? 17 : 18} color={compact ? palette.compactAccent : ink} />
      )}
      <Text style={[styles.title, choice && styles.choiceTitle, compact && styles.compactTitle, { color: ink }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 49,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 17,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  compact: {
    minHeight: 44,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    alignSelf: "flex-start",
    maxWidth: "100%",
  },
  choice: { minHeight: 44, paddingVertical: 10, paddingHorizontal: 14 },
  title: { fontSize: 15, fontWeight: "600", textAlign: "center", flexShrink: 1 },
  choiceTitle: { fontSize: 13, fontWeight: "500" },
  compactTitle: { fontSize: 14, lineHeight: 20, fontWeight: "600" },
});
