import { useCallback, useRef, useState, type ReactNode } from "react";
import { router, useFocusEffect } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { avatarVariant } from "../lib/avatar";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { useDiscussionInteractions } from "../lib/discussion-interactions";
import DiscussionPostActions from "./DiscussionPostActions";
import { canReadPost, visibleTopics } from "../lib/discussion-model";
import { friendCopy } from "../lib/friends-copy";
import { Body, Busy, Button, Notice, Screen, colors } from "./community-ui";
import { TextAction } from "./CommunityControls";
import DiscussionVerse from "./DiscussionVerse";
import { CelestialAvatar } from "./MemberAvatar";
import SafetyFooter from "./SafetyFooter";
import { TranslatedText } from "./TranslatedText";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { replyCount } from "../lib/plural";
import {
  translationCopy,
  useConversationTranslations,
} from "../lib/conversation-translations";

function openDiscussion(topic: string) {
  router.push({ pathname: "/discussion", params: { topic } });
}

export default function PublicDiscussions({
  query,
  header,
  back,
}: {
  query: string;
  header: ReactNode;
  back: boolean;
}) {
  const { profile } = useApp();
  const c = (key: string) => friendCopy(profile.language, key);
  const tr = useInterfaceCopy();
  const { state, userId, error, reload, loadMore, hasMore, loadingMore } =
    useCommunity();
  const paged = useRef(false);
  const [loading, setLoading] = useState(true);
  const term = query.trim();
  const topics = visibleTopics(state).map((topic) => {
    const replies = topic.replies.filter((reply) => canReadPost(state, reply));
    return { topic, replyCount: replies.length, previews: replies.slice(-3) };
  });
  const interactions = useDiscussionInteractions(userId, topics.map(({ topic }) => topic.id));
  const translatedItems = topics.flatMap(({ topic, previews }) => [
    { id: `title:${topic.id}`, reference: topic.id, text: topic.title, source: "community_title" as const },
    { id: `body:${topic.id}`, reference: topic.id, text: topic.body, source: "community_body" as const },
    ...previews.map((reply) => ({
      id: `reply:${reply.id}`, reference: reply.id, text: reply.body, source: "community_body" as const,
    })),
  ]);
  const { translations, unavailable } = useConversationTranslations(
    translatedItems,
    profile.language,
  );
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      let active = true;
      paged.current = false;
      setLoading(true);
      void reload(undefined, true, term).finally(() => {
        if (active) setLoading(false);
      });
      const timer = setInterval(() => {
        if (!paged.current) void reload(undefined, true, term);
      }, 30000);
      return () => {
        active = false;
        clearInterval(timer);
      };
    }, [reload, term, userId]),
  );
  const append = () => {
    paged.current = true;
    void loadMore();
  };
  if (!userId)
    return (
      <Screen place="window" back={back} home>
        {header}
        <Body>{c("Sign in to take part in discussions.")}</Body>
        <Button title={c("Sign in")} onPress={() => router.push("/sign-in")} />
        <SafetyFooter />
      </Screen>
    );
  return (
    <Screen
      place="window"
      back={back}
      home
      onNearEnd={!loading && hasMore && !loadingMore && !error ? append : undefined}
    >
      {header}
      <Button compact
        icon="create-outline"
        title={c("Start a discussion")}
        onPress={() => router.push({ pathname: "/friends", params: { compose: "1", from: "discover" } })}
      />
      <Notice text={error ? tr(error) : c(interactions.error)} />
      {unavailable && <Body small>{translationCopy(profile.language, "unavailable")}</Body>}
      {loading && <Body small>{c("Loading discussions…")}</Body>}
      {!loading &&
        topics.map(({ topic, replyCount: count, previews }) => (
          <View key={topic.id} style={styles.post}>
            <View style={styles.author}>
              <CelestialAvatar variant={avatarVariant(topic.author)} size={32} />
              <Text style={styles.byline}>{topic.name}</Text>
            </View>
            <TranslatedText
              heading
              language={profile.language}
              onPress={() => openDiscussion(topic.id)}
              original={topic.title}
              translation={translations[`title:${topic.id}`]}
              style={styles.title}
            />
            <TranslatedText
              lines={4}
              language={profile.language}
              onPress={() => openDiscussion(topic.id)}
              original={topic.body}
              translation={translations[`body:${topic.id}`]}
              style={styles.body}
            />
            <DiscussionVerse
              compact
              id={topic.verseId}
              reference={topic.reference}
              fallbackTitle={topic.title}
            />
            {previews.length > 0 && (
              <View style={styles.replies}>
                {previews.map((reply) => (
                  <View key={reply.id} style={styles.reply}>
                    <Text style={styles.replyAuthor}>{reply.name}</Text>
                    <TranslatedText
                      lines={2}
                      language={profile.language}
                      original={reply.body}
                      translation={translations[`reply:${reply.id}`]}
                      style={styles.replyText}
                    />
                  </View>
                ))}
              </View>
            )}
            <DiscussionPostActions topic={topic} translatedTitle={translations[`title:${topic.id}`]} interactions={interactions} comment={
              <View style={styles.footer}>
                <TextAction
                  icon="chatbubble-outline"
                  title={count > previews.length ? c("View all comments") : tr("Comments")}
                  onPress={() => openDiscussion(topic.id)}
                />
                {count > 0 && count < 100 && (
                  <Text style={styles.byline}>{replyCount(profile.language, count)}</Text>
                )}
              </View>
            } />
          </View>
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
      {loadingMore && <Busy />}
      {!loading && !!error && (
        <TextAction
          title={tr("Try again")}
          disabled={loadingMore}
          onPress={() => paged.current ? append() : void reload(undefined, true, term)}
        />
      )}
      <SafetyFooter />
    </Screen>
  );
}

const styles = StyleSheet.create({
  post: {
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    gap: 10,
  },
  author: { flexDirection: "row", alignItems: "center", gap: 9 },
  byline: { flexShrink: 1, color: colors.muted, fontSize: 13 },
  title: { color: colors.ink, fontSize: 20, lineHeight: 28, fontWeight: "600" },
  body: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  replies: {
    borderLeftWidth: 1,
    borderLeftColor: colors.line,
    paddingLeft: 13,
    marginLeft: 8,
    marginTop: 4,
    gap: 10,
  },
  reply: { gap: 2 },
  replyAuthor: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  replyText: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
});
