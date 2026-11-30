import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "./quiet-ui";

/** A quiet progress line; the reading itself gets the prominent stage title. */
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
    <View
      style={s.steps}
      accessible={!onChoose}
      accessibilityLabel={
        !onChoose ? `${current + 1}. ${labels[current]}` : undefined
      }
    >
      {labels.map((label, index) =>
        onChoose ? (
          <Pressable
            key={label}
            accessibilityRole="button"
            accessibilityLabel={`${index + 1}. ${label}`}
            accessibilityState={{ selected: current === index }}
            onPress={() => onChoose(index)}
            style={s.link}
          >
            <Text
              style={[
                s.label,
                (current === index || completed.includes(index)) && s.active,
              ]}
            >
              {label}
              {completed.includes(index) ? " ✓" : ""}
            </Text>
            <View
              style={[
                s.segment,
                (current === index || completed.includes(index)) && s.segmentOn,
              ]}
            />
          </Pressable>
        ) : (
          <View
            key={label}
            style={[
              s.segment,
              s.grow,
              (index <= current || completed.includes(index)) && s.segmentOn,
            ]}
          />
        ),
      )}
    </View>
  );
}
const s = StyleSheet.create({
  steps: { flexDirection: "row", gap: 8, alignItems: "center" },
  link: { flex: 1, minHeight: 44, justifyContent: "center", gap: 10 },
  label: { color: colors.muted, fontSize: 14, textAlign: "center" },
  active: { color: colors.goldInk },
  grow: { flex: 1 },
  segment: { height: 3, borderRadius: 2, backgroundColor: colors.line },
  segmentOn: { backgroundColor: colors.gold },
});
