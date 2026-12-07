import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Body, Button, Field, Screen, colors, serif } from "../components/quiet-ui";
import SafetyFooter from "../components/SafetyFooter";
import { useGatheringGroups } from "../components/GatheringGroups";
import { useApp } from "../lib/state";
import { weekLanguage } from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";

// Every group, to browse: the ones open now (still joinable in their first two
// days), then the ones waiting to open, closest to opening first. Each card
// opens the group's page, where people join. At the end, Suggest a group.
export default function Groups() {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  const [search, setSearch] = useState("");
  const live = useGatheringGroups(lang ? "live" : null, search);
  const upcoming = useGatheringGroups(lang ? "upcoming" : null, search);
  if (!lang) return <Screen back home><Body>{weekCopy("en", "groupsOffline")}</Body></Screen>;
  const say = (key: Parameters<typeof weekCopy>[1]) => weekCopy(lang, key);
  return (
    <Screen back home>
      <Text style={s.title}>{say("groupsTitle")}</Text>
      <Text style={s.lead}>{say("groupsLead")}</Text>
      <Field label={say("groupsSearch")} hideLabel placeholder={say("groupsSearch")} value={search} onChangeText={setSearch} />
      {live.cards.length > 0 && (
        <View style={s.section}>
          <Text style={s.head}>
            <Text style={s.label}>{say("groupsOpenNow").toUpperCase()}</Text>
            <Text style={s.hint}>{`  ·  ${say("groupsOpenNowHint")}`}</Text>
          </Text>
          {live.cards}
        </View>
      )}
      <View style={s.section}>
        <Text style={s.head}>
          <Text style={s.label}>{say("groupsWaiting").toUpperCase()}</Text>
          <Text style={s.hint}>{`  ·  ${say("groupsWaitingHint")}`}</Text>
        </Text>
        {upcoming.cards.length ? upcoming.cards : upcoming.status}
      </View>
      <View style={s.suggest}>
        <Text style={s.lead}>{say("groupsMissing")}</Text>
        <Button secondary title={say("suggestGroup")} onPress={() => router.push("/week-suggest")} />
      </View>
      <SafetyFooter />
    </Screen>
  );
}
const s = StyleSheet.create({
  title: { color: "#FFF8E9", fontFamily: serif, fontSize: 32, lineHeight: 38 },
  lead: { color: colors.muted, fontSize: 15, lineHeight: 22 },
  section: { gap: 12 },
  head: { marginTop: 6 },
  label: { color: colors.goldInk, fontSize: 12, letterSpacing: 1.8, fontWeight: "600" },
  hint: { color: colors.muted, fontSize: 13 },
  suggest: { gap: 10, marginTop: 8, paddingTop: 16, borderTopWidth: 1, borderColor: colors.line },
});
