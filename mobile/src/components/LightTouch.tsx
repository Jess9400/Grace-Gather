import { useEffect, useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type PanResponderInstance } from "react-native";
import { Ionicons } from "@expo/vector-icons";

// EXPLORATION (branch explore/adaptive, not for main).
/**
 * Slide a finger up or down on the church to change its light, the way the
 * iPhone camera changes exposure. Up is brighter (day), down is candlelight.
 * A short slider with a sun appears beside the finger while it moves, then
 * goes. Taps still reach whatever is underneath.
 *
 * Returns the touch handlers to spread on any view that shows the church,
 * and the slider to draw once above everything.
 */
export function useLightTouch({
  level,
  onChange,
  onRelease,
  disabled,
}: {
  /** 0 is full daylight, 1 is candlelight. */
  level: number;
  onChange: (level: number) => void;
  onRelease?: (level: number) => void;
  disabled?: boolean;
}) {
  const [touch, setTouch] = useState<{ x: number; y: number } | null>(null);
  const start = useRef(level);
  const current = useRef(level);
  const off = useRef(!!disabled);
  // When the last slide ended, so the tap that some browsers send as the
  // finger lifts is not taken for a tap on what lies underneath.
  const ended = useRef(0);
  // Kept current for the gesture handlers, which are created once.
  const handlers = useRef({ onChange, onRelease });
  useEffect(() => {
    off.current = !!disabled;
    current.current = level;
    handlers.current = { onChange, onRelease };
  });
  // Made once, after the first draw; its callbacks read the refs above when
  // a finger moves, never while the screen is being drawn.
  const [responder, setResponder] = useState<PanResponderInstance | null>(null);
  useEffect(() => {
    setResponder(
      PanResponder.create({
        // Only a clear vertical slide starts it, so a tap works as before.
        onMoveShouldSetPanResponder: (_e, g) => !off.current && Math.abs(g.dy) > 10 && Math.abs(g.dy) > Math.abs(g.dx) * 1.5,
        onPanResponderGrant: (e) => {
          start.current = current.current;
          setTouch({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY });
        },
        onPanResponderMove: (_e, g) => {
          // A slide of about 260 points covers the whole range.
          const next = Math.max(0, Math.min(1, start.current + g.dy / 260));
          current.current = next;
          handlers.current.onChange(next);
        },
        onPanResponderRelease: () => {
          ended.current = Date.now();
          setTouch(null);
          handlers.current.onRelease?.(current.current);
        },
        onPanResponderTerminate: () => {
          ended.current = Date.now();
          setTouch(null);
          handlers.current.onRelease?.(current.current);
        },
      }),
    );
  }, []);
  const slider = touch ? (
    <View pointerEvents="none" style={[s.slider, { left: Math.max(16, touch.x + 34), top: Math.max(90, touch.y - 70) }]}>
      <View style={s.track} />
      <View style={[s.sun, { top: level * 112 }]}>
        <Ionicons name={level > 0.5 ? "moon" : "sunny"} size={16} color="#F6D98B" />
      </View>
    </View>
  ) : null;
  /** True just after a slide; use it to ignore the tap that ends one. */
  const justSlid = () => Date.now() - ended.current < 350;
  return { panHandlers: responder?.panHandlers ?? {}, slider, justSlid };
}

const s = StyleSheet.create({
  slider: { position: "absolute", width: 28, height: 140, alignItems: "center" },
  track: { position: "absolute", top: 14, bottom: 14, width: 2, borderRadius: 1, backgroundColor: "#F6D98BCC" },
  sun: {
    position: "absolute", width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center",
    backgroundColor: "#1B1612CC", borderWidth: 1, borderColor: "#F6D98B",
  },
});
