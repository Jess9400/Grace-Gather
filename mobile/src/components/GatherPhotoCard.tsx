import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, serif } from "./quiet-ui";
import WeekArt from "./WeekArt";
import EventTypeTag from "./EventTypeTag";

const christiansAbroadArt = require("../../assets/gatherings/christians-abroad.jpg");

function isChristiansAbroad(title: string) {
  return /^christians (?:(?:that|who) (?:live|leave|are living)|living) abroad\b/i.test(
    title.trim(),
  );
}

export function GatheringCover({ title }: { title: string }) {
  if (!isChristiansAbroad(title)) return null;
  return (
    <Image
      source={christiansAbroadArt}
      accessible={false}
      resizeMode="cover"
      style={s.cover}
    />
  );
}

export default function GatherPhotoCard({
  tradition,
  eyebrow,
  typeLabel,
  title,
  detail,
  action,
  onPress,
}: {
  tradition: string;
  eyebrow: string;
  typeLabel?: string;
  title: string;
  detail: string;
  action?: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={s.space} />
      <View style={s.veil}>
        <View style={s.metadata}>
          {typeLabel && <EventTypeTag label={typeLabel} />}
          <Text style={s.eyebrow}>{eyebrow.toUpperCase()}</Text>
        </View>
        <Text style={s.title}>{title}</Text>
        <View style={s.row}>
          <Text style={s.detail}>{detail}</Text>
          {action && (
            <View style={s.button}>
              <Text style={s.action}>{action}</Text>
            </View>
          )}
        </View>
      </View>
    </>
  );
  const illustrated = (
    <WeekArt tradition={tradition} crossAt={70} style={s.art}>
      {content}
    </WeekArt>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[typeLabel, eyebrow, title, detail, action].filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [s.card, pressed && s.pressed]}
    >
      {illustrated}
    </Pressable>
  ) : <View style={s.card}>{illustrated}</View>;
}

const s = StyleSheet.create({
  card: {
    flexGrow: 1,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#C9A45C88",
    backgroundColor: colors.white,
  },
  pressed: { opacity: 0.85 },
  cover: { width: "100%", height: 160, borderRadius: 16 },
  art: { flexGrow: 1, minHeight: 270, justifyContent: "flex-end" },
  space: { flex: 1, minHeight: 80 },
  veil: { padding: 18, gap: 8, backgroundColor: "#1B1612D4" },
  metadata: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  eyebrow: {
    flexShrink: 1,
    color: colors.goldInk,
    fontSize: 11.5,
    letterSpacing: 1.6,
    fontWeight: "600",
  },
  title: { color: colors.ink, fontFamily: serif, fontSize: 28, lineHeight: 34 },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 12,
  },
  detail: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
    flexGrow: 1,
    flexBasis: 140,
  },
  button: {
    backgroundColor: colors.green,
    borderRadius: 22,
    minHeight: 44,
    maxWidth: "100%",
    paddingHorizontal: 18,
    justifyContent: "center",
  },
  action: { color: colors.paper, fontWeight: "600", fontSize: 15 },
});
