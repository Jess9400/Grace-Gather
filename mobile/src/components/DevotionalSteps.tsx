import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./quiet-ui";

/** Four readable stages, with a clear current step and room for larger text. */
export default function DevotionalSteps({
  labels,
  current,
  completed = [],
  onChoose,
}: {
  labels: string[];
  current: number;
  completed?: number[];
  onChoose?: (index: number) => void;
}) {
  return (
    <View style={s.steps}>
      {labels.map((label, index) => (
        <Pressable
          key={label}
          accessibilityRole={onChoose ? "button" : "text"}
          accessibilityLabel={`${index + 1}. ${label}`}
          accessibilityState={{
            selected: current === index,
            disabled: !onChoose,
          }}
          disabled={!onChoose}
          onPress={() => onChoose?.(index)}
          style={[s.step, current === index && s.current]}
        >
          <View style={[s.number, current === index && s.numberOn]}>
            {completed.includes(index) ? (
              <Ionicons
                name="checkmark"
                size={16}
                color={current === index ? colors.paper : colors.goldInk}
              />
            ) : (
              <Text style={[s.numberText, current === index && s.numberTextOn]}>
                {index + 1}
              </Text>
            )}
          </View>
          <Text style={[s.label, current === index && s.labelOn]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  steps: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  step: {
    flexBasis: "45%",
    flexGrow: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    padding: 9,
    borderRadius: 12,
  },
  current: { backgroundColor: colors.pale },
  number: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.white,
  },
  numberOn: { backgroundColor: colors.goldInk },
  numberText: { fontSize: 14, color: colors.muted },
  numberTextOn: { color: colors.paper, fontWeight: "600" },
  label: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.muted },
  labelOn: { color: colors.ink, fontWeight: "600" },
});
