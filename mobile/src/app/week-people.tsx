import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Busy, Button, Notice, Screen, colors, serif } from "../components/quiet-ui";
import { CelestialAvatar } from "../components/MemberAvatar";
import { useApp } from "../lib/state";
import { avatarVariant } from "../lib/avatar";
import { forgetWeekState, weekCommand, weekLanguage, weekRoomParams, type WeekMember } from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";

// Who is in the group. Friends are made the ordinary way: a request the other
// person accepts in Friends and messages. Nobody is chosen in secret or paired up.
export default function WeekPeople() {
  const { profile } = useApp();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const lang = weekLanguage(profile.language);
  const [members, setMembers] = useState<WeekMember[] | null>(null);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setMembers(await weekCommand<WeekMember[]>("members", weekRoomParams(groupId)));
    } catch {
      setMembers([]);
    }
  }, [groupId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  if (!lang) return null;
  const say = (key: Parameters<typeof weekCopy>[1]) => weekCopy(lang, key);
  const act = async (work: () => Promise<unknown>, after?: () => void) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await work();
      if (after) after();
      else await load();
    } catch {
      setNotice(say("failed"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen back>
      <Text style={s.title}>{say("people")}</Text>
      <View style={s.rule} />
      {!members ? (
        <Busy />
      ) : (
        members.map((m) => (
          <View key={m.key} style={s.row}>
            <CelestialAvatar variant={avatarVariant(m.key)} size={40} />
            <Text style={s.name}>{m.mine ? say("you") : m.name}</Text>
            {m.mine ? null : m.friend === "friends" ? (
              <Text style={s.state}>{say("friends")}</Text>
            ) : m.friend === "sent" ? (
              <Text style={s.state}>{say("sent")}</Text>
            ) : m.friend === "incoming" ? (
              <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/friends", params: { view: "friends", requests: "1" } })} hitSlop={10}>
                <Text style={s.action}>{say("incoming")}</Text>
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${say("addFriend")}: ${m.name}`}
                disabled={busy}
                hitSlop={10}
                onPress={() => void act(() => weekCommand("befriend", { member: m.key, ...weekRoomParams(groupId) }))}
              >
                <Text style={s.action}>{say("addFriend")}</Text>
              </Pressable>
            )}
          </View>
        ))
      )}
      <Text style={s.note}>{say("peopleNote")}</Text>
      {!!notice && <Notice text={notice} />}
      <Button
        secondary
        title={say("leave")}
        loading={busy}
        onPress={() => void act(() => weekCommand("leave", weekRoomParams(groupId)), () => {
          forgetWeekState();
          router.dismissTo({ pathname: "/friends", params: { view: "groups" } });
        })}
      />
    </Screen>
  );
}
const s = StyleSheet.create({
  title: { color: "#FFF8E9", fontFamily: serif, fontSize: 28, lineHeight: 35, textAlign: "center" },
  rule: { width: 34, height: 2, backgroundColor: colors.gold, alignSelf: "center" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  name: { color: colors.ink, fontSize: 17, flex: 1 },
  state: { color: colors.muted, fontSize: 14.5 },
  action: { color: colors.goldInk, fontSize: 14.5, fontWeight: "600" },
  note: { color: colors.muted, fontSize: 14.5, lineHeight: 22, textAlign: "center" },
});
