import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { colors } from "./quiet-ui";

export default function PrivateThankYouHeart({ reducedMotion, onDone }: {
  reducedMotion: boolean;
  onDone: () => void;
}) {
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    opacity.setValue(reducedMotion ? 1 : 0);
    scale.setValue(reducedMotion ? 1 : 0.35);
    const useNativeDriver = Platform.OS !== "web";
    const show = reducedMotion ? Animated.delay(1000) : Animated.sequence([
      Animated.parallel([
        Animated.timing(scale, { toValue: 1.2, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver }),
        Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver }),
      ]),
      Animated.delay(420),
    ]);
    const animation = Animated.sequence([
      show,
      Animated.timing(opacity, { toValue: 0, duration: reducedMotion ? 0 : 280, useNativeDriver }),
    ]);
    animation.start(({ finished }) => {
      if (finished) onDone();
    });
    return () => animation.stop();
  }, [onDone, opacity, reducedMotion, scale]);
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.overlay}>
      <Animated.View style={[s.heart, { opacity, transform: [{ scale }] }]}>
        <Ionicons name="heart" size={63} color={colors.goldInk} accessible={false} />
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", zIndex: 5 },
  heart: { width: 96, height: 96, borderRadius: 48, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
});
