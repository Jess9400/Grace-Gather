import { useClock } from "../../lib/use-clock";
import { useEffect, useState } from "react";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Button,
  Notice,
  Busy,
  Card,
  Subheading,
} from "../../components/community-ui";
import { Disclosure, TextAction } from "../../components/CommunityControls";
import RoomControls from "../../components/RoomControls";
import GatheringSafetyReport from "../../components/GatheringSafetyReport";
import { GatheringCover } from "../../components/GatherPhotoCard";
import SafetyFooter from "../../components/SafetyFooter";
import { useAudioRoom } from "../../lib/audio-room";
import { gathering, Gathering, speakerInviteLink } from "../../lib/gatherings";
import { Share, StyleSheet, View } from "react-native";
import { storyText } from "../../lib/discover";
import { useApp } from "../../lib/state";
import { formatTimeRange } from "../../lib/time-range";
import { communityCopy } from "../../lib/community-copy";
import { useSignedIn } from "../../lib/account";
import { hasCompletedOnboarding } from "../../lib/onboarding";
import { isDiscussionId } from "../../lib/discussion-link";

export default function GatheringPage() {
  const params = useLocalSearchParams<{ id?: string; invite?: string; speaker?: string }>();
  const { profile } = useApp();
  const signedIn = useSignedIn();
  const c = (key: string) => communityCopy(profile.language, key);
  if (!isDiscussionId(params.id)) return <Screen back home><Body>{c("gatheringUnavailable")}</Body></Screen>;
  if (signedIn === null) return <Screen back home><Busy /></Screen>;
  if (!signedIn) return <Screen back home><Button title={c("signInGatherings")} onPress={() => router.push("/sign-in")} /></Screen>;
  if (!hasCompletedOnboarding(profile)) {
    const { id, invite, speaker } = params;
    return <Redirect href={{ pathname: "/onboarding", params: { gathering: id, invite, speaker } }} />;
  }
  return <GatheringDetails key={params.id} />;
}

function GatheringDetails() {
  const now = useClock();
  const { id, invite, speaker } = useLocalSearchParams<{
      id: string;
      invite?: string;
      speaker?: string;
    }>(),
    { profile } = useApp(),
    audio = useAudioRoom(),
    c = (k: string) => communityCopy(profile.language, k);
  const [pendingCancel, setPendingCancel] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [hostError, setHostError] = useState("");
  async function act(action: string) {
    const setActionError = action === "cancel" || action === "cancel_series" ? setHostError : setError;
    setActionError("");
    setActionBusy(true);
    try {
      await gathering(action, { id, invite });
      setItem(await gathering("details", { id, invite }));
      setPendingCancel("");
    } catch {
      setActionError("actionError");
    } finally {
      setActionBusy(false);
    }
  }
  const [item, setItem] = useState<Gathering | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    void gathering("details", { id, invite })
      .then((data) => {
        if (active) setItem(data);
      })
      .catch(() => {
        if (active) setError("gatheringUnavailable");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, invite]);
  async function inviteSpeaker() {
    setActionBusy(true);
    setHostError("");
    try {
      await Share.share({ message: await speakerInviteLink(id) });
    } catch {
      setHostError("actionError");
    } finally {
      setActionBusy(false);
    }
  }

  const start = item ? new Date(item.starts_at) : null;
  const end = item ? new Date(item.ends_at) : null;
  const upcoming = !!start && start.getTime() > now;
  const cancelled = item?.status === "cancelled";
  const ended = item?.status === "ended" || (!!end && end.getTime() <= now);
  const canManage = item?.hosting && item.status === "published" && upcoming;
  const canReserve = item && !item.hosting && item.status === "published" && upcoming;
  const roomOpen = !cancelled && audio.session?.id === id;
  const locale = profile.language;
  const where = item
    ? [item.hosting ? c("youAreHosting") : item.host_name, item.topic, item.language.toUpperCase()]
        .filter(Boolean).join(" · ")
    : "";
  const when = start && end ? formatTimeRange(locale, start, end) : "";
  const status = cancelled ? "cancelled" : ended ? "ended" : item?.reserved && !item.hosting && upcoming ? "reservedPlace" : "";

  return (
    <Screen back home>
      {item ? (
        <>
          <GatheringCover title={storyText(item.title, "en")} />
          <View style={s.header}>
            <Heading>{storyText(item.title, locale)}</Heading>
            {!!where && <Body small>{where}</Body>}
          </View>
          <Card>
            <Subheading>{c("gatheringSchedule")}</Subheading>
            <Body>{when}</Body>
            {item.series_id && <Body small>{c("weekly")}</Body>}
            {!!status && <Body small>{c(status)}</Body>}
            <Notice text={c(error || audio.notice)} />
            {canReserve ? (
              item.reserved ? (
                <>
                  <Body small>{c("gatheringReminderNote")}</Body>
                  <TextAction
                    title={c("cancelReservation")}
                    disabled={actionBusy}
                    onPress={() => void act("leave")}
                  />
                </>
              ) : (
                <Button
                  title={c("reserve")}
                  loading={actionBusy}
                  onPress={() => void act("reserve")}
                />
              )
            ) : null}
            {!cancelled && !ended && !roomOpen && (!upcoming || item.hosting) && (
              <>
                {upcoming
                  ? <Body small>{c("hostStartsNote")}</Body>
                  : <Body small>{c(item.hosting ? "gatheringHostMicOn" : "gatheringGuestMicOff")}</Body>}
                {audio.session && <Body small>{c("switchRoom")}</Body>}
                <Button
                  title={c(item.hosting ? "startGathering" : "joinMuted")}
                  disabled={upcoming}
                  loading={audio.busy}
                  onPress={() => item.hosting
                    ? void audio.join(id, invite, speaker, { mic: true })
                    : void audio.join(id, invite, speaker)}
                />
              </>
            )}
          </Card>
          {roomOpen && <RoomControls />}
          <Body>{storyText(item.description, locale)}</Body>
          {canManage && (
            <Disclosure title={c("gatheringHostControls")} disabled={actionBusy}>
              <Notice text={c(hostError)} />
              {pendingCancel ? (
                <>
                  <Subheading>{c(pendingCancel === "cancel_series" ? "cancelSeries" : "cancelSession")}</Subheading>
                  <Button title={c("keepSession")} disabled={actionBusy} onPress={() => setPendingCancel("")} />
                  <Button secondary title={c("confirmCancel")} loading={actionBusy} onPress={() => void act(pendingCancel)} />
                </>
              ) : (
                <>
                  <Body small>{c("guestSpeakerNote")}</Body>
                  <Button
                    compact
                    icon="person-add-outline"
                    title={c("inviteGuestSpeaker")}
                    loading={actionBusy}
                    onPress={() => void inviteSpeaker()}
                  />
                  <TextAction title={c("cancelSession")} onPress={() => setPendingCancel("cancel")} />
                  {item.series_id && (
                    <TextAction title={c("cancelSeries")} onPress={() => setPendingCancel("cancel_series")} />
                  )}
                </>
              )}
            </Disclosure>
          )}
          {!cancelled && !ended && !roomOpen && (
            <Disclosure title={c(item.hosting ? "gatheringBeforeHosting" : "gatheringBeforeJoining")}>
              <Body small>{c(item.hosting ? "hostJoinNotice" : "joinNotice")}</Body>
            </Disclosure>
          )}
          {!item.hosting && <GatheringSafetyReport id={id} invite={invite} />}
        </>
      ) : (
        <>
          <Heading>{c("gatherings")}</Heading>
          <Notice text={c(error)} />
          {loading && <Busy />}
        </>
      )}
      <SafetyFooter />
    </Screen>
  );
}

const s = StyleSheet.create({
  header: { gap: 8 },
});
