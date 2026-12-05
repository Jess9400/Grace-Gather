import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Body, Button, Card, Subheading } from "./quiet-ui";
import { UsernameField, useUsernameCheck } from "./UsernameField";
import { friends, friendUsername } from "../lib/friends";
import { friendCopy } from "../lib/friends-copy";
import { usernameSeed } from "../lib/username";
import type { Language } from "../lib/content";

export default function FriendSearchCard({ language, profileName }: {
  language: Language;
  profileName: string;
}) {
  const c = (key: string) => friendCopy(language, key);
  const [username, setUsername] = useState<string | null>(null);
  const [supported, setSupported] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [lost, setLost] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    void friends("list").then((data) => {
      if (!active) return;
      setSupported(data.usernames === true);
      setUsername(data.me?.username ?? null);
    }).catch(() => {});
    return () => { active = false; };
  }, []));

  const check = useUsernameCheck(draft, username, editing);
  if (!supported) return null;

  function edit() {
    setDraft(username ?? usernameSeed(profileName));
    setError(false);
    setSaved(false);
    setLost("");
    setEditing(true);
  }

  async function save() {
    if (busy || !check.ok || draft === lost) return;
    setBusy(true);
    setError(false);
    try {
      // Older servers need a name to create a directory entry.
      if (draft !== username)
        await friendUsername("set", { username: draft, name: profileName.trim() || `@${draft}` });
      setUsername(draft);
      setEditing(false);
      setSaved(true);
    } catch (error) {
      if (/username_taken/.test(String((error as Error)?.message))) setLost(draft);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <Subheading>{c("How friends find you")}</Subheading>
      <Body small>{c("Friends see your profile name and can always find you by username.")}</Body>
      {editing ? (
        <>
          <UsernameField c={c} value={draft} status={draft === lost ? "taken" : check.status}
            suggestions={check.suggestions} onChange={setDraft} />
          {error && <Body small>{c("Could not complete this. Please try again.")}</Body>}
          <Button title={c("Save username")} loading={busy}
            disabled={busy || !check.ok || draft === lost} onPress={() => void save()} />
          <Button secondary title={c("Cancel")} disabled={busy} onPress={() => setEditing(false)} />
        </>
      ) : (
        <>
          {username && <Body>{`@${username}`}</Body>}
          {saved && <Body small>{c("Saved")}</Body>}
          <Button secondary title={c(username ? "Change username" : "Choose your username")} onPress={edit} />
        </>
      )}
    </Card>
  );
}
