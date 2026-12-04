import { useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from "react-native";
import type { Language } from "../lib/content";
import type { Gathering } from "../lib/gatherings";
import { communityCopy } from "../lib/community-copy";
import { storyText } from "../lib/discover";
import { useReducedMotion } from "../lib/use-reduced-motion";
import { Body } from "./community-ui";
import { TextAction } from "./CommunityControls";
import GatherPhotoCard, {
  christiansAbroadArt,
  isChristiansAbroad,
} from "./GatherPhotoCard";

export default function LiveSessionCarousel({
  sessions,
  counts,
  now,
  tradition,
  language,
  onOpen,
}: {
  sessions: Gathering[];
  counts: Record<string, number>;
  now: number;
  tradition: string;
  language: Language;
  onOpen: (id: string) => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const reducedMotion = useReducedMotion();
  const c = (key: string) => communityCopy(language, key);
  const card = (session: Gathering) => {
    const live = Date.parse(session.starts_at) <= now;
    const start = new Date(session.starts_at);
    const when = start.toLocaleString(language, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
    const availability =
      counts[session.id] > 0
        ? `${counts[session.id]} ${c("listening")}`
        : c("readyToJoin");
    const status = live
      ? `${availability} · ${c("hostedBy")} ${session.host_name}`
      : [when, session.reserved ? `✓ ${c("reservedPlace")}` : ""]
          .filter(Boolean)
          .join("\n");
    const action = live
      ? "joinNow"
      : session.reserved || session.hosting
        ? "viewGathering"
        : "reserve";
    return (
      <GatherPhotoCard
        tradition={tradition}
        image={
          isChristiansAbroad(storyText(session.title, "en"))
            ? christiansAbroadArt
            : undefined
        }
        eyebrow={c(live ? "liveNow" : "upcoming")}
        title={storyText(session.title, language)}
        detail={status}
        action={c(action)}
        onPress={() => onOpen(session.id)}
      />
    );
  };
  if (sessions.length === 0) return null;
  if (sessions.length === 1) return card(sessions[0]);

  const index = Math.min(page, sessions.length - 1);
  const go = (next: number) => {
    scroll.current?.scrollTo({ x: next * width, animated: !reducedMotion });
  };
  return (
    <View
      onLayout={({ nativeEvent }) => {
        const next = nativeEvent.layout.width;
        if (next !== width) {
          setWidth(next);
          setPage(0);
        }
      }}
    >
      {width > 0 && (
        <>
          <ScrollView
            key={width}
            ref={scroll}
            horizontal
            pagingEnabled
            decelerationRate="fast"
            showsHorizontalScrollIndicator={false}
            onScroll={({ nativeEvent }) =>
              setPage(
                Math.max(0, Math.round(nativeEvent.contentOffset.x / width)),
              )
            }
            scrollEventThrottle={32}
          >
            {sessions.map((session) => (
              <View key={session.id} style={{ width }}>
                {card(session)}
              </View>
            ))}
          </ScrollView>
          <View style={s.controls}>
            <TextAction
              icon="chevron-back"
              iconOnly
              title={c("previousPage")}
              disabled={index === 0}
              onPress={() => go(index - 1)}
            />
            <Body small>
              {index + 1} / {sessions.length}
            </Body>
            <TextAction
              icon="chevron-forward"
              iconOnly
              title={c("nextPage")}
              disabled={index === sessions.length - 1}
              onPress={() => go(index + 1)}
            />
          </View>
        </>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
});
