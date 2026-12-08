import { useState } from "react";
import { Text, View, type StyleProp, type TextStyle } from "react-native";
import { fitOneLine } from "../lib/one-line";

/**
 * A capital-letter label that always stays on one line. It takes the room
 * left in its row and steps its size down just enough to fit. With
 * `hideIfCramped`, a label that would not fit even at its smallest readable
 * size is left out rather than cut off.
 */
export default function OneLine({
  text,
  style,
  size = 11,
  spacing = 1.2,
  smallest = 8.5,
  hideIfCramped = false,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  size?: number;
  spacing?: number;
  smallest?: number;
  hideIfCramped?: boolean;
}) {
  const [room, setRoom] = useState(0);
  const fit = fitOneLine(text, room, size, spacing, smallest);
  return (
    <View style={{ flex: 1, minWidth: 0 }} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      {(fit.fits || !hideIfCramped) && (
        <Text numberOfLines={1} style={[style, { fontSize: fit.size, letterSpacing: fit.spacing }]}>
          {text}
        </Text>
      )}
    </View>
  );
}
