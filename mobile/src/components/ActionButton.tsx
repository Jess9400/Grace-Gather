import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";

export type ActionButtonProps = {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
};

type Palette = { fill: string; primaryInk: string; secondaryInk: string; line: string };

/** Page and form actions share their shape and interaction states across surfaces. */
export function ActionButton({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
  accessibilityLabel,
  palette,
}: ActionButtonProps & { palette: Palette }) {
  const ink = secondary ? palette.secondaryInk : palette.primaryInk;
  const unavailable = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: unavailable, busy: loading }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        secondary
          ? { borderWidth: 1, borderColor: palette.line }
          : { backgroundColor: palette.fill },
        { opacity: loading ? 0.8 : disabled ? 0.45 : pressed ? 0.75 : 1 },
      ]}
    >
      {loading && <ActivityIndicator accessible={false} size="small" color={ink} />}
      <Text style={[styles.title, { color: ink }]}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 49,
    borderRadius: 25,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 15, fontWeight: "600", textAlign: "center", flexShrink: 1 },
});
