import { Image, Pressable, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { colors, serif } from "./quiet-ui";
import WeekArt, { type WeekArtView } from "./WeekArt";
import CategoryTag from "./CategoryTag";
import { StatusBadge } from "./UnreadBadge";

const christiansAbroadArt = require("../../assets/gatherings/christians-abroad.jpg");

export function gatheringCoverSource(title: string): ImageSourcePropType | undefined {
  return /^christians (?:(?:that|who) (?:live|leave|are living)|living) abroad\b/i.test(
    title.trim(),
  ) ? christiansAbroadArt : undefined;
}

export function GatheringCover({ title }: { title: string }) {
  const source = gatheringCoverSource(title);
  if (!source) return null;
  return (
    <Image
      source={source}
      accessible={false}
      resizeMode="cover"
      style={s.cover}
    />
  );
}

export default function GatherPhotoCard({
  tradition,
  view,
  compact,
  banner,
  eyebrow,
  typeLabel,
  countdown,
  title,
  detail,
  action,
  onPress,
}: {
  tradition: string;
  view?: WeekArtView;
  compact?: boolean;
  banner?: ImageSourcePropType;
  eyebrow: string;
  typeLabel?: string;
  countdown?: string;
  title: string;
  detail: string;
  action?: string;
  onPress?: () => void;
}) {
  const content = (
    <>
      <View style={[s.space, compact && s.spaceCompact]} />
      <View style={s.veil}>
        <View style={s.metadata}>
          {typeLabel && <CategoryTag label={typeLabel} />}
          <Text style={s.eyebrow}>{eyebrow.toUpperCase()}</Text>
          {countdown && (
            <View style={s.countdown}>
              <StatusBadge label={countdown} icon="time-outline" />
            </View>
          )}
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
  const illustrated = banner ? (
    <View style={s.art}>
      <Image
        source={banner}
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no"
        resizeMode="cover"
        style={s.banner}
      />
      {content}
    </View>
  ) : (
    <WeekArt tradition={tradition} view={view} crossAt={compact ? 50 : 70} style={[s.art, compact && s.artCompact]}>
      {content}
    </WeekArt>
  );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[typeLabel, eyebrow, countdown, title, detail, action].filter(Boolean).join(". ")}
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
  // Group cards sit three to a page, so they are a little shorter.
  artCompact: { minHeight: 216 },
  spaceCompact: { minHeight: 60 },
  banner: { position: "absolute", top: 0, left: 0, width: "100%", height: "100%" },
  space: { flex: 1, minHeight: 80 },
  veil: { padding: 18, gap: 8, backgroundColor: "#1B1612D4" },
  metadata: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  countdown: { marginLeft: "auto", flexShrink: 1 },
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
