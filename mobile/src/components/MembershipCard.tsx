import { useCallback, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Body, Button, Card, Subheading, colors, serif } from "./quiet-ui";
import {
  membershipStatus,
  onUpgrade,
  showUpgrade,
  upgradeSnapshot,
  type Membership,
} from "../lib/membership";
import { foundingCopy } from "../lib/founding-copy";
import membershipCopy from "../lib/membership-copy.json";
import type { Language } from "../lib/content";

// Profile: your plan at a glance, in a card like the others on the page.
// The button opens the same membership sheet as before.
export default function MembershipCard({ language }: { language: Language }) {
  const c = membershipCopy[language];
  const [member, setMember] = useState<Membership | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      let latest = 0;
      const refresh = () => {
        const request = ++latest;
        void membershipStatus()
          .then((value) => {
            if (alive && request === latest) setMember(value);
          })
          .catch(() => {});
      };
      refresh();
      const unsubscribe = onUpgrade(() => {
        if (upgradeSnapshot() === null) refresh();
      });
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refresh();
      });
      return () => {
        alive = false;
        unsubscribe();
        subscription.remove();
      };
    }, []),
  );
  const pro = member?.plan === "pro" && !member.admin;
  const plan = member?.admin
    ? c.adminStatus
    : pro
      ? c.proStatus
      : member
        ? c.freeStatus
        : "";
  const detail = pro
    ? member?.expiresAt
      ? c.accessUntil.replace(
          "{date}",
          new Date(member.expiresAt).toLocaleDateString(language, {
            day: "numeric",
            month: "long",
            year: "numeric",
          }),
        )
      : c.active
    : member?.admin
      ? ""
      : "";
  return (
    <Card>
      <Subheading>{c.membership}</Subheading>
      {member?.founder && (
        <Text style={s.badge}>✦ {foundingCopy[language].badge}</Text>
      )}
      {!!plan && (
        <View style={s.fact}>
          <Text style={s.factTitle}>{c.plan}</Text>
          <Text style={s.factValue}>{plan}</Text>
        </View>
      )}
      {member?.founder ? (
        <Body small>{foundingCopy[language].active}</Body>
      ) : (
        !!detail && <Body small>{detail}</Body>
      )}
      {/* Free members: the same promise as the Pro screen, then what it brings. */}
      {!!member && !pro && !member.admin && (
        <View style={s.pitch}>
          <Text style={s.headline}>{c.cardTitle}</Text>
          <Text style={s.benefits}>{c.cardPitch}</Text>
        </View>
      )}
      {!member?.founder && (
        <Button
          secondary={pro || !!member?.admin}
          title={pro || member?.admin ? c.manage : c.seePro}
          onPress={() => showUpgrade("membership")}
        />
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  badge: {
    alignSelf: "flex-start",
    borderColor: colors.gold,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    color: colors.goldInk,
    fontWeight: "600",
  },
  fact: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 16,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  pitch: { gap: 6 },
  benefits: { fontSize: 15, lineHeight: 22, color: colors.goldInk },
  headline: {
    fontFamily: serif,
    fontSize: 20,
    lineHeight: 26,
    color: colors.ink,
  },
  factTitle: { fontSize: 14, lineHeight: 20, color: colors.cardMuted },
  factValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
