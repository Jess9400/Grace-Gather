import { useState } from "react";
import { Image, View, type StyleProp, type ViewStyle } from "react-native";

const ART = {
  catholic: require("../../assets/church/scenes/catholic-night.jpg"),
  orthodox: require("../../assets/church/scenes/orthodox-night.jpg"),
  protestant: require("../../assets/church/scenes/protestant-night.jpg"),
};
// The church pictures are tall (869 × 1810) and their cross sits about 39%
// of the way down. This shows a slice of the picture with the cross at
// `crossAt` pixels from the top of the frame, whatever the width.
const RATIO = 1810 / 869;
const CROSS = 0.39;

// Each permanent group shows a different part of the same church, so the
// cards can be told apart at a glance: the cross, the table at the front
// (the open Bible, the altar candles, the candle stand), or the pews where
// people sit side by side. The numbers are how far down each picture that
// part sits.
export type WeekArtView = "cross" | "table" | "pews";
const FOCUS: Record<keyof typeof ART, Record<WeekArtView, number>> = {
  catholic: { cross: CROSS, table: 0.48, pews: 0.64 },
  orthodox: { cross: CROSS, table: 0.53, pews: 0.67 },
  protestant: { cross: CROSS, table: 0.52, pews: 0.67 },
};
const TOPIC_VIEW: Record<string, WeekArtView> = { "new-to-faith": "table", friends: "pews" };
const VIEWS: WeekArtView[] = ["cross", "table", "pews"];
/** The view for a group topic. Suggested topics take one of the three, always the same one. */
export function weekArtView(topicId?: string | null): WeekArtView {
  if (!topicId) return "cross";
  if (TOPIC_VIEW[topicId]) return TOPIC_VIEW[topicId];
  if (!topicId.startsWith("s-")) return "cross";
  let sum = 0;
  for (let i = 0; i < topicId.length; i++) sum += topicId.charCodeAt(i);
  return VIEWS[sum % VIEWS.length];
}

export default function WeekArt({
  tradition,
  crossAt,
  view = "cross",
  style,
  children,
}: {
  tradition: string;
  /** Where the chosen part of the picture sits, in pixels from the top of the frame. */
  crossAt: number;
  view?: WeekArtView;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const [frame, setFrame] = useState({ width: 0, height: 0 });
  const width = frame.width;
  const height = width * RATIO;
  const key = (tradition in ART ? tradition : "protestant") as keyof typeof ART;
  // Never slide so far that the picture stops covering the frame.
  const lowest = Math.min(0, frame.height - height);
  return (
    <View
      style={[{ overflow: "hidden" }, style]}
      onLayout={(event) => {
        const { width: w, height: h } = event.nativeEvent.layout;
        setFrame((old) => (old.width === w && old.height === h ? old : { width: w, height: h }));
      }}
    >
      {width > 0 && (
        <Image
          source={ART[key]}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{
            position: "absolute",
            left: 0,
            width,
            height,
            top: Math.max(lowest, Math.min(0, crossAt - height * FOCUS[key][view])),
          }}
        />
      )}
      {children}
    </View>
  );
}
