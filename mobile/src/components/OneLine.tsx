import { useState } from "react";
import { Text, View, type StyleProp, type TextStyle } from "react-native";
import { CAPITALS, fitOneLine } from "../lib/one-line";

/**
 * A label that always stays on one line. It takes the room left in its row
 * and steps its size down just enough to fit.
 *
 * When it would not fit even at its smallest readable size:
 *  - `fallback` shows a shorter wording instead ("DAY 8");
 *  - `hideIfCramped` leaves the label out rather than cutting it off;
 *  - `wrapIfCramped` lets a title run onto a second line at its normal size.
 */
export default function OneLine({
  text,
  style,
  size = 11,
  spacing = 1.2,
  smallest = 8.5,
  letter = CAPITALS,
  fallback,
  sizeFor,
  hideIfCramped = false,
  wrapIfCramped = false,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  size?: number;
  spacing?: number;
  smallest?: number;
  letter?: number;
  fallback?: string;
  /** Size as if this text were shown, so labels in a row share one size. */
  sizeFor?: string;
  hideIfCramped?: boolean;
  wrapIfCramped?: boolean;
}) {
  const [room, setRoom] = useState(0);
  const full = fitOneLine(sizeFor ?? text, room, size, spacing, smallest, letter);
  const shown = full.fits || !fallback ? text : fallback;
  const fit = shown === text ? full : fitOneLine(shown, room, size, spacing, smallest, letter);
  return (
    <View style={{ flex: 1, minWidth: 0 }} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      {!fit.fits && wrapIfCramped ? (
        <Text style={style}>{shown}</Text>
      ) : (fit.fits || !hideIfCramped) && (
        <Text numberOfLines={1} style={[style, { fontSize: fit.size, letterSpacing: fit.spacing }]}>
          {shown}
        </Text>
      )}
    </View>
  );
}
