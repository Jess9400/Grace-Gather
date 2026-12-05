import { useCallback, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { View } from "react-native";
import { gathering, type Gathering } from "../lib/gatherings";
import { isPersonalSession, nextSessionPerSeries } from "../lib/gathering-list";
import { communityCopy } from "../lib/community-copy";
import type { Language } from "../lib/content";
import { useClock } from "../lib/use-clock";
import { Busy, Notice } from "./quiet-ui";
import GatheringSessionRow from "./GatheringSessionRow";

export default function PersonalGatheringSessions({ language }: { language: Language }) {
  const now = useClock();
  const [sessions, setSessions] = useState<Gathering[] | null>(null);
  const [failed, setFailed] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    let fetching = false;
    async function load() {
      if (fetching) return;
      fetching = true;
      try {
        const rows: Gathering[] = await gathering("list");
        if (active) {
          setSessions(rows);
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        fetching = false;
      }
    }

    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []));

  if (failed) return <Notice text={communityCopy(language, "gatheringsLoadError")} />;
  if (!sessions) return <Busy />;
  const visible = nextSessionPerSeries(sessions.filter((session) => isPersonalSession(session, now)));
  if (!visible.length) return null;

  return (
    <View style={{ gap: 8 }}>
      {visible.map((session) => (
        <GatheringSessionRow
          key={session.id}
          session={session}
          language={language}
          now={now}
          onPress={() => router.push({ pathname: "/gathering/[id]", params: { id: session.id } })}
        />
      ))}
    </View>
  );
}
