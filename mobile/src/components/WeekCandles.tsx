import { StyleSheet, View } from "react-native";

// Seven candles for the seven days of a group: one is lit for each day so
// far. They are quiet decoration; the day is also written in words beside them.
export default function WeekCandles({ lit, small = false }: { lit: number; small?: boolean }) {
  const scale = small ? 0.8 : 1;
  return (
    <View
      style={[s.row, { gap: 14 * scale, height: 56 * scale }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: 7 }, (_, i) => {
        const on = i < lit;
        return (
          <View key={i} style={{ alignItems: "center", justifyContent: "flex-end" }}>
            {on && (
              <View
                style={[
                  s.flame,
                  { width: 10 * scale, height: 16 * scale, marginBottom: 3 * scale },
                ]}
              />
            )}
            <View
              style={[
                s.candle,
                { width: 10 * scale, height: 30 * scale },
                !on && s.unlit,
              ]}
            />
          </View>
        );
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end" },
  candle: { borderRadius: 3, backgroundColor: "#E6D5B2" },
  unlit: { backgroundColor: "#5A4A3A", opacity: 0.7 },
  flame: {
    borderRadius: 8,
    backgroundColor: "#FFD98A",
    boxShadow: "0 0 16px 7px rgba(255, 201, 106, 0.45)",
  },
});
