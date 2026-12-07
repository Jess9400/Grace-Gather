import GatherPhotoCard, { gatheringCoverSource } from "./GatherPhotoCard";
import { communityCopy } from "../lib/community-copy";
import { gatheringCountdown } from "../lib/gathering-list";
import { storyText } from "../lib/discover";
import { useApp } from "../lib/state";
import type { Gathering } from "../lib/gatherings";
import { formatTimeRange } from "../lib/time-range";

export default function GatheringSessionCard({
  session, now, participants = 0, showCountdown = false, onPress,
}: {
  session: Gathering;
  now: number;
  participants?: number;
  showCountdown?: boolean;
  onPress: () => void;
}) {
  const { profile: { language, tradition } } = useApp();
  const c = (key: string) => communityCopy(language, key);
  const started = Date.parse(session.starts_at) <= now;
  const status = started
    ? participants > 0
      ? `${c("live")} · ${participants} ${c("listening")}`
      : c("readyToJoin")
    : session.hosting ? c("youAreHosting") : session.reserved ? c("reservedPlace") : c("upcoming");
  const countdown = showCountdown ? gatheringCountdown(session.starts_at, now) : null;
  const schedule = formatTimeRange(language, new Date(session.starts_at), new Date(session.ends_at));

  return (
    <GatherPhotoCard
      tradition={tradition}
      banner={gatheringCoverSource(storyText(session.title, "en"))}
      typeLabel={c("liveSessionType")}
      eyebrow={status}
      countdown={countdown ? c("sessionStartsIn").replace("{time}", countdown) : undefined}
      title={storyText(session.title, language)}
      detail={[schedule, `${c("hostedBy")} ${session.host_name}`, session.topic,
        session.language.toUpperCase(), session.visibility === "invite" ? c("inviteOnly") : ""]
        .filter(Boolean).join(" · ")}
      action={c("viewGathering")}
      onPress={onPress}
    />
  );
}
