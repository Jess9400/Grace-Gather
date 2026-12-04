import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { canReadPost, visibleTopics } from "../lib/discussion-model";
import { friendCopy } from "../lib/friends-copy";
import { Body, Button, Notice } from "./quiet-ui";
import { TextAction } from "./CommunityControls";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { DiscussionCard } from "./Discussions";
import { replyCount } from "../lib/plural";
import {
  translationCopy,
  useConversationTranslations,
} from "../lib/conversation-translations";

export default function PublicDiscussions({ query }: { query: string }) {
  const { profile } = useApp();
  const c = (key: string) => friendCopy(profile.language, key);
  const tr = useInterfaceCopy();
  const { state, userId, error, reload, loadMore, hasMore, loadingMore } =
    useCommunity();
  const loadedCount = useRef(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    loadedCount.current = state.topics.length;
  }, [state.topics.length]);
  const term = query.trim();
  const topics = visibleTopics(state);
  const translatedItems = topics.flatMap((topic) => [
    { id: `title:${topic.id}`, reference: topic.id, text: topic.title, source: "community_title" as const },
    { id: `body:${topic.id}`, reference: topic.id, text: topic.body, source: "community_body" as const },
  ]);
  const { translations, unavailable } = useConversationTranslations(
    translatedItems,
    profile.language,
  );
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      setLoading(true);
      void reload(undefined, true, term).finally(() => {
        if (active) setLoading(false);
      });
      const timer = setInterval(() => {
        if (loadedCount.current <= 20) void reload(undefined, true, term);
      }, 30000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [reload, term, userId]),
  );
  if (!userId)
    return (
      <>
        <Body>{c("Sign in to take part in discussions.")}</Body>
        <Button title={c("Sign in")} onPress={() => router.push("/sign-in")} />
      </>
    );
  return (
    <>
      <Button
        title={c("Start a discussion")}
        onPress={() =>
          router.push({ pathname: "/friends", params: { compose: "1" } })
        }
      />
      <Notice text={error ? tr(error) : ""} />
      {unavailable && <Body small>{translationCopy(profile.language, "unavailable")}</Body>}
      {loading && <Body small>{c("Loading discussions…")}</Body>}
      {!loading &&
        topics.map((topic) => (
          <DiscussionCard
            key={topic.id}
            topic={topic}
            tag={topic.reference || c("Discussion")}
            detail={replyCount(
              profile.language,
              topic.replies.filter((reply) => canReadPost(state, reply)).length,
            )}
            title={translations[`title:${topic.id}`]}
            preview={translations[`body:${topic.id}`]}
            onPress={() =>
              router.push({
                pathname: "/friends",
                params: { topic: topic.id, from: "discover" },
              })
            }
          />
        ))}
      {!loading && !topics.length && !error && (
        <Body>
          {c(
            term.length >= 2
              ? "No matching discussions found."
              : "No discussions yet. Start the first one.",
          )}
        </Body>
      )}
      {term.length === 1 && (
        <Body small>
          {c("Enter at least two characters.")}
        </Body>
      )}
      {!loading && hasMore && (
        <TextAction
          title={c("More discussions")}
          disabled={loadingMore}
          onPress={() => void loadMore()}
        />
      )}
    </>
  );
}
