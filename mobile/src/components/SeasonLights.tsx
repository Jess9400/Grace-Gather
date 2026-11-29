import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from "react-native";
import { useReducedMotion } from "../lib/use-reduced-motion";

// During Advent, a few warm specks of candlelight drift slowly upward through
// the church. Not snow: Christmas is summer for many of our people. Nothing
// moves when Reduce Motion is on or when Home is not on screen.
const MOTES = [
  { x: 0.1, size: 5, duration: 14000, delay: 0 },
  { x: 0.22, size: 4, duration: 17000, delay: 2500 },
  { x: 0.34, size: 6, duration: 15000, delay: 6000 },
  { x: 0.47, size: 4, duration: 18000, delay: 1200 },
  { x: 0.58, size: 5, duration: 16000, delay: 8000 },
  { x: 0.69, size: 4, duration: 19000, delay: 4200 },
  { x: 0.8, size: 6, duration: 15500, delay: 10000 },
  { x: 0.9, size: 4, duration: 17500, delay: 3300 },
  { x: 0.16, size: 4, duration: 20000, delay: 12000 },
  { x: 0.74, size: 5, duration: 18500, delay: 14000 },
];

function Mote({ x, size, duration, delay, width, height }: (typeof MOTES)[number] & { width: number; height: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, duration, delay]);
  return (
    <Animated.View
      style={[
        s.mote,
        {
          left: x * width,
          top: height * 0.92,
          width: size,
          height: size,
          borderRadius: size,
          opacity: t.interpolate({ inputRange: [0, 0.15, 0.75, 1], outputRange: [0, 0.95, 0.7, 0] }),
          transform: [
            { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -height * 0.7] }) },
            { translateX: t.interpolate({ inputRange: [0, 0.3, 0.6, 1], outputRange: [0, 10, -6, 8] }) },
          ],
        },
      ]}
    />
  );
}

export default function SeasonLights({ active }: { active: boolean }) {
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  if (!active || reduced !== false) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {MOTES.map((m, i) => (
        <Mote key={i} {...m} width={width} height={height} />
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  mote: {
    position: "absolute",
    backgroundColor: "#FFE2A8",
    boxShadow: "0 0 10px 4px rgba(255, 210, 130, 0.7)",
  },
});
