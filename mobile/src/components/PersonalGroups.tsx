import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { View } from "react-native";
import { gathering, type Gathering } from "../lib/gatherings";
import { isPersonalSession, nextSessionPerSeries } from "../lib/gathering-list";
import { communityCopy } from "../lib/community-copy";
import type { Language } from "../lib/content";
import { useClock } from "../lib/use-clock";
import { weekCommand, weekGroups, weekLanguage, weekSeenAt, type WeekState } from "../lib/week-together";
import { weekCopy } from "../lib/week-copy";
import { Body, Busy, Notice } from "./quiet-ui";
import { TextAction } from "./CommunityControls";
import { Pagination, usePagination } from "./Pagination";
import GatheringSessionCard from "./GatheringSessionCard";
import WeekCard from "./WeekCard";

export default function PersonalGroups({ language, signedIn }: { language: Language; signedIn: boolean }) {
  const now = useClock(1000);
  const groupLanguage = weekLanguage(language);
  const [week, setWeek] = useState<WeekState | null>(null);
  const [seen, setSeen] = useState("");
  const [sessions, setSessions] = useState<Gathering[] | null>(null);
  const [weekFailed, setWeekFailed] = useState(false);
  const [sessionsFailed, setSessionsFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    if (!signedIn) return;
    let active = true;
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      await Promise.allSettled([
        weekCommand<WeekState>("state", { language: groupLanguage ?? "en" })
          .then(async (next) => {
            const lastSeen = await weekSeenAt().catch(() => "");
            if (!active) return;
            setWeek(next);
            setSeen(lastSeen);
            setWeekFailed(false);
          })
          .catch(() => { if (active) setWeekFailed(true); }),
        gathering("list")
          .then((next: Gathering[]) => {
            if (!active) return;
            setSessions(next);
            setSessionsFailed(false);
          })
          .catch(() => { if (active) setSessionsFailed(true); }),
      ]);
      fetching = false;
    }
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [groupLanguage, signedIn]));

  const activeChats = weekGroups(week).filter((group) => !group.ended &&
    (group.status === "forming" || (group.endsAt && Date.parse(group.endsAt) > now)));
  const visible = nextSessionPerSeries((sessions ?? []).filter((session) => isPersonalSession(session, now)));
  const rows = [
    ...activeChats.map((mine) => ({ kind: "chat" as const, mine })),
    ...visible.map((session) => ({ kind: "session" as const, session })),
  ];
  const paging = usePagination(rows);
  if (!signedIn) return null;

  return (
    <View style={{ gap: 8 }}>
      {weekFailed && groupLanguage && <Notice text={weekCopy(groupLanguage, "groupsOffline")} />}
      {sessionsFailed && <Notice text={communityCopy(language, "gatheringsLoadError")} />}
      {((!week && !weekFailed) || (!sessions && !sessionsFailed)) && <Busy />}
      <Pagination {...paging} />
      {paging.items.map((item) => item.kind === "chat" ? (
        <WeekCard key={item.mine.id ?? "chat"} mine={item.mine} seen={seen} />
      ) : (
        <GatheringSessionCard
          key={item.session.id}
          session={item.session}
          now={now}
          showCountdown
          onPress={() => router.push({ pathname: "/gathering/[id]", params: { id: item.session.id } })}
        />
      ))}
      {week && !rows.length && (sessions || sessionsFailed) && (
        groupLanguage ? (
          <View style={{ alignItems: "flex-start", gap: 8 }}>
            <Body>{weekCopy(groupLanguage, "noJoinedGroups")}</Body>
            <TextAction title={weekCopy(groupLanguage, "exploreGroups")} icon="calendar-outline" onPress={() => router.push("/groups")} />
          </View>
        ) : <Body>{communityCopy(language, "noChatGroups")}</Body>
      )}
    </View>
  );
}
