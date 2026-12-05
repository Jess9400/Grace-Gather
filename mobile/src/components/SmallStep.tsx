import { useEffect, useRef, useState, type ReactNode } from "react";
import { View, Text, Pressable, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { useApp } from "../lib/state";
import { pendingStep } from "../lib/small-step";
import { jc } from "../lib/journal-copy";

// A private invitation after a chosen action, without a completion requirement.
type InvitationStyles = {
  grabHandle: StyleProp<ViewStyle>;
  title: StyleProp<TextStyle>;
  primary: StyleProp<ViewStyle>;
  primaryText: StyleProp<TextStyle>;
  secondary: StyleProp<ViewStyle>;
  secondaryText: StyleProp<TextStyle>;
};

export function StepCheckIn({
  styles,
  onWrite,
  children,
}: {
  styles: InvitationStyles;
  onWrite: () => void;
  children: ReactNode;
}) {
  const { journalItems, profile, claimWeeklyJournalCheckIn } = useApp();
  const [offered, setOffered] = useState(false);
  const attempted = useRef(false);
  const mounted = useRef(false);
  const due = !!pendingStep(journalItems, new Date(), profile.weeklyCheckInAt);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => {
    if (!due || attempted.current) return;
    attempted.current = true;
    void claimWeeklyJournalCheckIn()
      .then((claimed) => {
        if (mounted.current && claimed) setOffered(true);
      })
      .catch(() => {});
  }, [due, claimWeeklyJournalCheckIn]);

  if (!offered) return children;
  return (
    <View style={{ gap: 10 }}>
      <View accessibilityElementsHidden importantForAccessibility="no" style={styles.grabHandle} />
      <Text accessibilityRole="header" style={styles.title}>
        {jc(profile.language, "weekly")}
      </Text>
      <Text style={[styles.secondaryText, { textAlign: "center", lineHeight: 21 }]}>
        {jc(profile.language, "weeklyIntro")}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setOffered(false);
          onWrite();
        }}
        style={styles.primary}
      >
        <Text style={styles.primaryText}>{jc(profile.language, "reflect")}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => setOffered(false)}
        style={styles.secondary}
      >
        <Text style={styles.secondaryText}>{jc(profile.language, "later")}</Text>
      </Pressable>
    </View>
  );
}
