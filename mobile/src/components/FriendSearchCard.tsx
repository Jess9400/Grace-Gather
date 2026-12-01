import { useCallback, useState } from "react";
import { StyleSheet, Switch, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import {
  Body,
  Button,
  Card,
  Field,
  Subheading,
  colors,
  switchColors,
} from "./quiet-ui";
import { UsernameField, useUsernameCheck } from "./UsernameField";
import { friends, friendUsername } from "../lib/friends";
import { friendCopy } from "../lib/friends-copy";
import { usernameSeed } from "../lib/username";
import type { Language } from "../lib/content";

type Me = { name: string; username: string | null; discoverable: boolean };

// Profile: how friends find you — your public name, your @username and
// whether search can find you. A username chosen here is not asked for again
// on the Friends page; anyone who skips it is asked there when they search.
export default function FriendSearchCard({
  language,
  profileName,
}: {
  language: Language;
  profileName: string;
}) {
  const c = (key: string) => friendCopy(language, key);
  // undefined while loading; null when friends have never been set up.
  const [me, setMe] = useState<Me | null | undefined>(undefined),
    [supported, setSupported] = useState(false),
    [editing, setEditing] = useState(false),
    [name, setName] = useState(""),
    [discoverable, setDiscoverable] = useState(false),
    [draft, setDraft] = useState(""),
    [lost, setLost] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [saved, setSaved] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      friends("list")
        .then((data) => {
          if (!alive) return;
          // Older servers have no usernames: the card stays hidden.
          setSupported(data.usernames === true);
          setMe(
            data.me
              ? {
                  name: data.me.name,
                  username: data.me.username ?? null,
                  discoverable: !!data.me.discoverable,
                }
              : null,
          );
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []),
  );
  const check = useUsernameCheck(draft, me?.username ?? null, editing);
  if (!supported || me === undefined) return null;
  // A username is optional here; once chosen it can be changed, not removed.
  const usernameReady = draft ? check.ok && draft !== lost : !me?.username;
  function edit() {
    const startName = me?.name ?? profileName.trim();
    setName(startName);
    setDiscoverable(me?.discoverable ?? false);
    setDraft(me?.username ?? usernameSeed(startName));
    setError(false);
    setSaved(false);
    setEditing(true);
  }
  async function save() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      if (draft && draft !== me?.username)
        await friendUsername("set", { username: draft, name });
      await friends("directory", { name, discoverable });
      setMe({
        name: name.trim(),
        username: draft || me?.username || null,
        discoverable,
      });
      setEditing(false);
      setSaved(true);
    } catch (e) {
      if (/username_taken/.test(String((e as Error)?.message))) setLost(draft);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <Subheading>{c("How friends find you")}</Subheading>
      {editing ? (
        <>
          <Field
            label={c("Your public name")}
            value={name}
            onChangeText={setName}
            maxLength={40}
          />
          <UsernameField
            c={c}
            value={draft}
            status={draft && draft === lost ? "taken" : check.status}
            suggestions={check.suggestions}
            onChange={setDraft}
          />
          <View style={s.switchRow}>
            <Text style={s.switchLabel}>
              {c("Let members find me by this name")}
            </Text>
            <Switch
              {...switchColors}
              accessibilityLabel={c("Let members find me by this name")}
              value={discoverable}
              onValueChange={setDiscoverable}
            />
          </View>
          <Body small>
            {c(
              "Only your chosen name appears in search. Your email stays private.",
            )}
          </Body>
          {error && (
            <Body small>{c("Could not complete this. Please try again.")}</Body>
          )}
          <Button
            title={c("Save")}
            loading={busy}
            disabled={busy || name.trim().length < 2 || !usernameReady}
            onPress={() => void save()}
          />
          <Button
            secondary
            title={c("Cancel")}
            onPress={() => setEditing(false)}
          />
        </>
      ) : (
        <>
          <View style={s.facts}>
            {(
              [
                [c("Your public name"), me?.name || c("Not chosen yet")],
                [
                  c("Username"),
                  me?.username ? `@${me.username}` : c("Not chosen yet"),
                ],
                [
                  c("In search"),
                  me?.discoverable
                    ? c("Friends can find you.")
                    : c("Hidden. Friends can still add you with your link."),
                ],
              ] as [string, string][]
            ).map(([title, value]) => (
              <View key={title} style={s.fact}>
                <Text style={s.factTitle}>{title}</Text>
                <Text style={s.factValue}>{value}</Text>
              </View>
            ))}
          </View>
          {saved && <Text style={s.saved}>{c("Saved")} ✓</Text>}
          <Button
            secondary
            title={c(me ? "Change" : "Set up my profile for friends")}
            onPress={edit}
          />
        </>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  facts: { borderTopWidth: 1, borderTopColor: colors.line },
  fact: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  factTitle: { fontSize: 14, lineHeight: 20, color: colors.cardMuted },
  factValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  switchLabel: { flex: 1, fontSize: 15, lineHeight: 21, color: colors.ink },
  saved: { fontSize: 15, fontWeight: "600", color: colors.goldInk },
});
