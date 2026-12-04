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

export default function WeekArt({
  tradition,
  crossAt,
  style,
  children,
}: {
  tradition: string;
  crossAt: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const height = width * RATIO;
  return (
    <View
      style={[{ overflow: "hidden" }, style]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {width > 0 && (
        <Image
          source={ART[tradition as keyof typeof ART] ?? ART.protestant}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{
            position: "absolute",
            left: 0,
            width,
            height,
            top: Math.min(0, crossAt - height * CROSS),
          }}
        />
      )}
      {children}
    </View>
  );
}
