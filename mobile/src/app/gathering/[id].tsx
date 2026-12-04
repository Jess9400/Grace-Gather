import { useClock } from "../../lib/use-clock";
import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Button,
  Notice,
  Busy,
} from "../../components/community-ui";
import RoomControls from "../../components/RoomControls";
import GatheringSafetyReport from "../../components/GatheringSafetyReport";
import { GatheringCover } from "../../components/GatherPhotoCard";
import SafetyFooter from "../../components/SafetyFooter";
import { useAudioRoom } from "../../lib/audio-room";
import { gathering, Gathering, speakerInviteLink } from "../../lib/gatherings";
import { Share } from "react-native";
import { storyText } from "../../lib/discover";
import { useApp } from "../../lib/state";
import { communityCopy } from "../../lib/community-copy";
export default function GatheringPage() {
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
  async function act(action: string) {
    setActionBusy(true);
    try {
      await gathering(action, { id, invite });
      setItem(await gathering("details", { id, invite }));
      setPendingCancel("");
      setError("");
    } catch {
      setError("actionError");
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
  return (
    <Screen back home>
      {item && <GatheringCover title={storyText(item.title, "en")} />}
      <Heading>
        {item ? storyText(item.title, profile.language) : c("gatherings")}
      </Heading>
      <Notice text={c(error)} />
      {loading && <Busy />}
      {item && (
        <>
          <Body>{storyText(item.description, profile.language)}</Body>
          {item.hosting ? (
            <Body small>
              {c("youAreHosting")} · {item.topic} · {item.language.toUpperCase()}
            </Body>
          ) : (
            <Body small>
              {item.host_name} · {item.topic} · {item.language.toUpperCase()}
            </Body>
          )}
          <Body small>
            {{ en: "Ends", pt: "Termina", es: "Termina", ru: "Окончание:" }[profile.language]}{" "}
            {new Date(item.ends_at).toLocaleString(profile.language, { timeZoneName: "short" })}
          </Body>
          {item.series_id && <Body small>{c("weekly")}</Body>}
          {item.reserved && item.status === "published" && Date.parse(item.starts_at) > now && (
            <Body>{c("reservedPlace")}</Body>
          )}
          {item.status === "published" &&
            Date.parse(item.starts_at) > now &&
            !item.hosting && (
              <>
                <Button
                  secondary
                  disabled={actionBusy}
                  title={c(item.reserved ? "cancelReservation" : "reserve")}
                  onPress={() => void act(item.reserved ? "leave" : "reserve")}
                />
                <Body small>{c("gatheringReminderNote")}</Body>
              </>
            )}
          {item.hosting &&
            item.status === "published" &&
            Date.parse(item.starts_at) > now && (
              <>
                {!pendingCancel ? (
                  <>
                    <Button
                      secondary
                      disabled={actionBusy}
                      title={c("inviteGuestSpeaker")}
                      onPress={() =>
                        void speakerInviteLink(id)
                          .then((message) => Share.share({ message }))
                          .catch(() => {})
                      }
                    />
                    <Body small>{c("guestSpeakerNote")}</Body>
                    <Button
                      secondary
                      title={c("cancelSession")}
                      onPress={() => setPendingCancel("cancel")}
                    />
                    {item.series_id && (
                      <Button
                        secondary
                        title={c("cancelSeries")}
                        onPress={() => setPendingCancel("cancel_series")}
                      />
                    )}
                  </>
                ) : (
                  <>
                    <Body>
                      {c(
                        pendingCancel === "cancel_series"
                          ? "cancelSeries"
                          : "cancelSession",
                      )}
                    </Body>
                    <Button
                      secondary
                      disabled={actionBusy}
                      title={c("confirmCancel")}
                      onPress={() => void act(pendingCancel)}
                    />
                    <Button
                      secondary
                      disabled={actionBusy}
                      title={c("keepSession")}
                      onPress={() => setPendingCancel("")}
                    />
                  </>
                )}
              </>
            )}
          {item.status === "cancelled" ? (
            <Body>{c("cancelled")}</Body>
          ) : audio.session?.id === id ? (
            <RoomControls />
          ) : (
            <>
              <Body small>
                {new Date(item.starts_at).toLocaleString(profile.language, {
                  timeZoneName: "short",
                })}
              </Body>
              <Notice text={c(audio.notice)} />
              <Body>{c(item.hosting ? "hostJoinNotice" : "joinNotice")}</Body>
              {audio.session && <Body small>{c("switchRoom")}</Body>}
              {item.status === "ended" || Date.parse(item.ends_at) <= now ? (
                <Body>{c("ended")}</Body>
              ) : item.hosting ? (
                // The host starts their own gathering with the microphone on.
                <>
                  <Button
                    title={c(audio.busy ? "connecting" : "startGathering")}
                    disabled={audio.busy || Date.parse(item.starts_at) > now}
                    onPress={() =>
                      void audio.join(id, invite, speaker, { mic: true })
                    }
                  />
                  {Date.parse(item.starts_at) > now && (
                    <Body small>{c("hostStartsNote")}</Body>
                  )}
                </>
              ) : (
                <Button
                  title={c(
                    audio.busy
                      ? "connecting"
                      : Date.parse(item.starts_at) > now
                        ? "not_started"
                        : "joinMuted",
                  )}
                  disabled={audio.busy || Date.parse(item.starts_at) > now}
                  onPress={() => void audio.join(id, invite, speaker)}
                />
              )}
            </>
          )}
          {/* Reporting a concern is for people attending, not the host. */}
          {!item.hosting && <GatheringSafetyReport id={id} invite={invite} />}
        </>
      )}
      <SafetyFooter />
    </Screen>
  );
}
