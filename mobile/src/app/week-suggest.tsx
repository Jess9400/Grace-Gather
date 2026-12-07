import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect } from "expo-router";
import { Busy, Button, Field, Notice, Screen, colors, serif } from "../components/quiet-ui";
import { useApp } from "../lib/state";
import { track } from "../lib/analytics";
import {
  weekCommand,
  weekError,
  weekLanguage,
  weekSuggest,
  type WeekState,
  type WeekSuggestion,
} from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";

// Suggest a group: a short title and one line. A moderator approves it before
// anyone sees it; then it is a group like any other, with the person who
// suggested it already in it.
export default function WeekSuggest() {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  const [state, setState] = useState<WeekState | null>(null);
  const [latest, setLatest] = useState<WeekSuggestion | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  const [lead, setLead] = useState("");
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState(false);
  const load = useCallback(async () => {
    if (!lang) return;
    try {
      const [next, mine] = await Promise.all([
        weekCommand<WeekState>("state", { language: lang }),
        weekSuggest<WeekSuggestion | null>("mine"),
      ]);
      setState(next);
      setLatest(mine);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [lang]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  if (!lang) return null;
  const say = (key: Parameters<typeof weekCopy>[1], values?: Record<string, string | number>) => weekCopy(lang, key, values);
  if (!state)
    return <Screen back>{failed ? <Notice text={say("failed")} /> : <Busy />}</Screen>;

  const name = profile.name.trim() || state.name;
  const isAdult = adult || state.adult;
  const waiting = latest?.status === "pending";
  const ready = isAdult && !!name && title.trim().length >= 3 && !waiting && !busy;
  const submit = async () => {
    setBusy(true);
    setNotice("");
    try {
      if (!state.adult) await weekCommand("adult");
      await weekSuggest("suggest", { title: title.trim(), lead: lead.trim(), language: lang });
      track("week_group_suggested");
      setSent(true);
      await load();
    } catch (error) {
      const code = weekError(error);
      setNotice(say(
        code.includes("no_links") ? "noLinks"
          : code.includes("already_suggested") ? "suggestOnePending"
            : code.includes("rate_limited") ? "suggestTooMany"
              : code.includes("name_required") ? "suggestNeedsName"
                : "failed",
      ));
    } finally {
      setBusy(false);
    }
  };
  const status = latest && (latest.status === "pending" || latest.status === "approved" || latest.status === "declined")
    ? say(latest.status === "pending" ? "suggestPending" : latest.status === "approved" ? "suggestApproved" : "suggestDeclined", { title: latest.title })
    : "";

  return (
    <Screen back keyboard>
      <Text style={s.title}>{say("suggestGroup")}</Text>
      <Text style={s.lead}>{say("suggestIntro")}</Text>
      <Text style={s.muted}>{say("suggestRules")}</Text>
      {!!status && <View style={s.status}><Text style={s.statusText}>{status}</Text></View>}
      {sent ? (
        <>
          <Notice text={say("suggestThanks")} />
          <Button secondary title={say("open")} onPress={() => router.back()} />
        </>
      ) : waiting ? (
        <Text style={s.muted}>{say("suggestOnePending")}</Text>
      ) : (
        <>
          <Field label={say("suggestTitle")} value={title} onChangeText={setTitle} maxLength={60} autoCapitalize="sentences" />
          <Text style={s.muted}>{say("suggestTitleHint")}</Text>
          <Field label={say("suggestLead")} value={lead} onChangeText={setLead} maxLength={160} autoCapitalize="sentences" />
          {!state.adult && (
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: isAdult }} onPress={() => setAdult(!isAdult)} style={s.check}>
              <View style={[s.box, isAdult && s.boxOn]}>
                {isAdult && <Ionicons name="checkmark" size={16} color={colors.paper} />}
              </View>
              <Text style={s.lead}>{say("adult")}</Text>
            </Pressable>
          )}
          <Text style={s.muted}>{say("rules")}</Text>
          {name ? (
            <Text style={s.muted}>{say("appearAs", { name })}</Text>
          ) : (
            <>
              <Text style={s.muted}>{say("suggestNeedsName")}</Text>
              <Button secondary title={say("editProfile")} onPress={() => router.push("/preferences")} />
            </>
          )}
          {!!notice && <Notice text={notice} />}
          <Button title={say("suggestSend")} disabled={!ready} loading={busy} onPress={() => void submit()} />
        </>
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  title: { color: "#FFF8E9", fontFamily: serif, fontSize: 32, lineHeight: 38 },
  lead: { color: colors.ink, fontSize: 17, lineHeight: 25, flex: 1 },
  muted: { color: colors.muted, fontSize: 14.5, lineHeight: 21 },
  status: { borderRadius: 16, borderWidth: 1, borderColor: "#C9A45C55", padding: 12 },
  statusText: { color: colors.goldInk, fontSize: 14.5, lineHeight: 21 },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: colors.gold, alignItems: "center", justifyContent: "center" },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
});
