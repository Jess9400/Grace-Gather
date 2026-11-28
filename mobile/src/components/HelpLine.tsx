import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Button, colors } from "./quiet-ui";
import {
  abuseLine,
  helpCopy,
  helplineNumbers,
  helplineText,
  helplineUrl,
} from "../lib/help-lines";
import { useHelpPlace } from "../lib/use-help-place";

// A short line that says where to find a person to talk to right now.
// "gentle" is for heavy moments that are not an emergency.
// "urgent" adds one-tap Call and Text buttons where the number is certain
// (988 in the United States and Canada, CVV 188 in Brazil).
export default function HelpLine({
  gentle = false,
  bare = false,
  urgent = false,
}: {
  gentle?: boolean;
  // Only the helpline itself, under a card that already asks the question.
  bare?: boolean;
  urgent?: boolean;
}) {
  const place = useHelpPlace();
  const lang = place.language;
  const url = helplineUrl(place);
  const numbers = urgent ? helplineNumbers(place) : null;
  return (
    <View style={s.wrap}>
      {!bare && (
        <Text style={s.lead}>{helpCopy(lang, gentle ? "gentle" : "ask")}</Text>
      )}
      {numbers && <HelplineButtons numbers={numbers} url={url} />}
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(url)}
        hitSlop={6}
      >
        <Text style={s.line}>{helplineText(place)}</Text>
      </Pressable>
    </View>
  );
}

// For someone writing about being hurt, threatened or controlled at home: a
// confidential domestic-violence line (one tap where the number is certain),
// what to do in immediate danger, and how to keep the entry private.
export function AbuseLine() {
  const place = useHelpPlace();
  const lang = place.language;
  const line = abuseLine(place);
  return (
    <View style={s.wrap}>
      <Text style={s.lead}>{helpCopy(lang, "harmAsk")}</Text>
      {line.numbers && <HelplineButtons numbers={line.numbers} url={line.url} />}
      <Pressable
        accessibilityRole="link"
        onPress={() => void Linking.openURL(line.url)}
        hitSlop={6}
      >
        <Text style={s.line}>{line.text}</Text>
      </Pressable>
      <Text style={s.note}>{helpCopy(lang, "harmPrivacy")}</Text>
    </View>
  );
}

// Call and Text buttons. A phone that cannot place calls or send texts (an iPad,
// a computer) opens the helpline's website instead.
export function HelplineButtons({
  numbers,
  url,
}: {
  numbers: { call: string; text?: string };
  url: string;
}) {
  const place = useHelpPlace();
  const lang = place.language;
  const open = (target: string) =>
    void Linking.openURL(target.replace(/-/g, "")).catch(() =>
      Linking.openURL(url),
    );
  return (
    <View style={s.buttons}>
      <Button
        title={`${helpCopy(lang, "call")} ${numbers.call}`}
        onPress={() => open(`tel:${numbers.call}`)}
      />
      {numbers.text && (
        <Button
          secondary
          title={`${helpCopy(lang, "text")} ${numbers.text}`}
          onPress={() => open(`sms:${numbers.text}`)}
        />
      )}
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { gap: 3 },
  buttons: { gap: 10, marginVertical: 6 },
  lead: { fontSize: 13, lineHeight: 19, color: colors.ink, fontWeight: "600" },
  note: { fontSize: 13, lineHeight: 19, color: colors.muted, marginTop: 4 },
  line: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textDecorationLine: "underline",
    textDecorationColor: colors.line,
  },
});
