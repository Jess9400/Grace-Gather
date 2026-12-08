import { useState } from "react";
import { Text, View, type StyleProp, type TextStyle } from "react-native";
import { CAPITALS, fitOneLine } from "../lib/one-line";

/**
 * Text that stays on one line with every word kept. It takes the room left
 * in its row and, when the words are too wide, sets them a little smaller
 * until they fit. Shrinking is always preferred to wrapping or to dropping
 * words.
 *
 * The real width of the words is measured once, out of sight, so the size is
 * exact in every language and typeface, on iPhone and on the web. Until that
 * measurement arrives, an estimate from the letter count is used.
 *
 * Only when the words would not fit even at `smallest`:
 *  - `wrapIfCramped` lets a long title use a second line at `wrapSize`;
 *  - `hideIfCramped` leaves an optional label out rather than cutting it.
 */
export default function OneLine({
  text,
  style,
  size = 11,
  spacing = 1.2,
  smallest = 8.5,
  letter = CAPITALS,
  sizeFor,
  hideIfCramped = false,
  wrapIfCramped = false,
  wrapSize,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  size?: number;
  spacing?: number;
  smallest?: number;
  letter?: number;
  /** Size as if this text were shown, so labels in a row share one size. */
  sizeFor?: string;
  hideIfCramped?: boolean;
  wrapIfCramped?: boolean;
  wrapSize?: number;
}) {
  const [room, setRoom] = useState(0);
  const [natural, setNatural] = useState<{ text: string; width: number } | null>(null);
  const measured = sizeFor ?? text;
  const estimate = fitOneLine(measured, room, size, spacing, smallest, letter);
  let fit = estimate;
  if (room && natural?.text === measured && natural.width > 0) {
    // One step under the exact size, so rounding never clips the last letter.
    const exact = Math.floor(((size * room) / natural.width) * 10 - 1) / 10;
    const chosen = Math.max(smallest, Math.min(size, exact));
    fit = { size: chosen, spacing: (spacing * chosen) / size, fits: exact >= smallest };
  }
  return (
    <View style={{ flex: 1, minWidth: 0 }} onLayout={(event) => setRoom(event.nativeEvent.layout.width)}>
      {/* The words at their normal size on an unlimited line, never seen. */}
      <View
        style={{ position: "absolute", width: 4000, flexDirection: "row", opacity: 0 }}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
      >
        <Text
          numberOfLines={1}
          style={[style, { fontSize: size, letterSpacing: spacing }]}
          onLayout={(event) => {
            const width = event.nativeEvent.layout.width;
            setNatural((old) => (old?.text === measured && old.width === width ? old : { text: measured, width }));
          }}
        >
          {measured}
        </Text>
      </View>
      {!fit.fits && wrapIfCramped ? (
        <Text style={[style, wrapSize ? { fontSize: wrapSize, lineHeight: Math.round(wrapSize * 1.25) } : null]}>{text}</Text>
      ) : (fit.fits || !hideIfCramped) && (
        <Text numberOfLines={1} style={[style, { fontSize: fit.size, letterSpacing: fit.spacing }]}>
          {text}
        </Text>
      )}
    </View>
  );
}
