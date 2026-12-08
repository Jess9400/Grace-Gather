import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Body, Button, Heading, Notice } from "./quiet-ui";
import { TextAction } from "./CommunityControls";
import PreviewDialog from "./PreviewDialog";
import { backend } from "../lib/backend";
import { friendCopy } from "../lib/friends-copy";
import { refreshPrayerBadges } from "../lib/notification-counts";
import type { Language } from "../lib/content";

const explanation = {
  en: "They’ll see your profile name in the request. Their profile stays private until they accept. The request doesn’t include what either of you wrote.",
  pt: "A pessoa verá seu nome de perfil no pedido. O perfil dela fica privado até aceitar. O pedido não inclui o que vocês escreveram.",
  es: "La persona verá tu nombre de perfil en la solicitud. Su perfil seguirá siendo privado hasta que acepte. La solicitud no incluye lo que escribieron.",
  ru: "В запросе будет видно имя вашего профиля. Профиль собеседника останется скрыт, пока он не примет запрос. Ваши сообщения не прикрепляются.",
};

export default function ComfortFriendRequest({ replyId, language }: { replyId: string; language: Language }) {
  const [status, setStatus] = useState("unavailable");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const title = friendCopy(language, "Add friend");
  const close = friendCopy(language, "Close");

  useFocusEffect(useCallback(() => {
    let active = true;
    void backend?.rpc("confession_friend_request", { p_reply: replyId }).then(({ data, error }) => {
      if (active) setStatus(error ? "unavailable" : data);
    });
    return () => { active = false; };
  }, [replyId]));

  async function send() {
    if (!backend || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const { data, error } = await backend.rpc("confession_friend_request", { p_reply: replyId, p_send: true });
      if (error || data !== "sent") throw Error("unavailable");
      setStatus("sent");
      setConfirm(false);
      refreshPrayerBadges();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (status === "sent") return <Body small>{friendCopy(language, "Request sent")}</Body>;
  if (status !== "available") return null;
  return (
    <>
      <TextAction title={title} icon="person-add-outline" onPress={() => { setFailed(false); setConfirm(true); }} />
      <PreviewDialog visible={confirm} busy={busy} closeLabel={close} onClose={() => setConfirm(false)}>
        <Heading>{title}</Heading>
        <Body>{explanation[language]}</Body>
        {failed && <Notice text={friendCopy(language, "Could not complete this. Please try again.")} />}
        <Button title={title} loading={busy} disabled={busy} onPress={() => void send()} />
        <TextAction title={close} disabled={busy} onPress={() => setConfirm(false)} />
      </PreviewDialog>
    </>
  );
}
