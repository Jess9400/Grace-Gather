import { useEffect, useState } from "react";
import { Animated, Easing, Image, StyleSheet, View } from "react-native";
import { useReducedMotion } from "../lib/use-reduced-motion";

// An Advent wreath with this week's candles lit (1–4), drawn in
// assets/season/svg. Catholic readers get the rose candle for Gaudete week.
// Flames flicker gently, and stay still when Reduce Motion is on.
const WREATH = {
  violet: require("../../assets/season/advent-wreath-violet.png"),
  rose: require("../../assets/season/advent-wreath-rose.png"),
};
// Wick tips in the drawing (fractions of 200×150), in lighting order.
export const WICKS = [
  { x: 0.1982, y: 0.3325 },
  { x: 0.3593, y: 0.5238 },
  { x: 0.6407, y: 0.2628 },
  { x: 0.8018, y: 0.4542 },
];

function Flame({ size, delay, still }: { size: number; delay: number; still: boolean }) {
  const [flicker] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(flicker, { toValue: 0.82, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 1.06, duration: 340, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 0.92, duration: 220, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(flicker, { toValue: 1, duration: 300, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [flicker, delay, still]);
  return (
    <Animated.View
      style={{
        width: size,
        height: size * 1.7,
        alignItems: "center",
        justifyContent: "flex-end",
        opacity: flicker,
        transform: [{ scaleY: flicker }],
        transformOrigin: "bottom",
      }}
    >
      <View style={[s.glow, { width: size * 1.6, height: size * 1.6, borderRadius: size }]} />
      <View
        style={{
          width: size * 0.62,
          height: size * 1.25,
          backgroundColor: "#FFD98A",
          borderTopLeftRadius: size,
          borderTopRightRadius: size,
          borderBottomLeftRadius: size * 0.4,
          borderBottomRightRadius: size * 0.4,
          boxShadow: `0 0 ${size}px ${size * 0.4}px rgba(255, 200, 110, 0.55)`,
        }}
      >
        <View
          style={{
            position: "absolute",
            bottom: size * 0.08,
            alignSelf: "center",
            width: size * 0.28,
            height: size * 0.55,
            borderRadius: size,
            backgroundColor: "#FFF6DA",
          }}
        />
      </View>
    </Animated.View>
  );
}

export default function AdventWreath({
  week,
  rose = false,
  width = 92,
}: {
  week: number;
  rose?: boolean;
  width?: number;
}) {
  const reduced = useReducedMotion();
  const height = width * 0.75;
  const flame = Math.max(6, width * 0.07);
  return (
    <View
      style={{ width, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image source={rose ? WREATH.rose : WREATH.violet} style={{ width, height }} />
      {WICKS.slice(0, Math.max(0, Math.min(4, week))).map((tip, i) => (
        <View
          key={i}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: tip.x * width - flame / 2,
            top: tip.y * height - flame * 1.7 + 1,
          }}
        >
          <Flame size={flame} delay={i * 170} still={reduced !== false} />
        </View>
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  glow: {
    position: "absolute",
    bottom: -4,
    alignSelf: "center",
    backgroundColor: "rgba(255, 196, 110, 0.18)",
  },
});
