import { backend } from "../lib/backend";
import {
  getStudyDiscussionBody,
  clearStudyDiscussionTopic,
} from "../lib/study-discussion-draft";
import { useCallback, useEffect, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Body,
  Button,
  Chip,
  Field,
  Heading,
  Notice,
  Screen,
  colors,
  serif,
} from "./quiet-ui";
import { TextAction } from "./CommunityControls";
import DiscussionVerse from "./DiscussionVerse";
import HelpLine from "./HelpLine";
import { helplineText } from "../lib/help-lines";
import { useHelpPlace } from "../lib/use-help-place";
import { useApp } from "../lib/state";
import { TranslatedText } from "./TranslatedText";
import { markDiscussionCommentsRead } from "../lib/people-activity";
import { copy, needsSupport } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import { useDiscussionInteractions, useSavedDiscussions } from "../lib/discussion-interactions";
import DiscussionPostActions from "./DiscussionPostActions";
import {
  canReadPost,
  visibleTopics,
  type Post,
  type Topic,
} from "../lib/discussion-model";
import { friendCopy } from "../lib/friends-copy";
import { replyCount } from "../lib/plural";
import { roomTheme } from "../lib/people-theme";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import {
  translationCopy,
  useConversationTranslations,
} from "../lib/conversation-translations";

// Public discussion posts and their moderated comments.

const OPEN = "Open discussion" as const;

// Discussions the signed-in member started, replied to, or saved.
export default function Discussions({
  verse,
  onClearVerse,
  onOpen,
  onStart,
  unread = [],
}: {
  // Show only discussions about this verse (arriving from the Bible).
  verse?: { id: string; reference: string } | null;
  onClearVerse: () => void;
  onOpen: (topicId: string) => void;
  onStart: () => void;
  unread?: { id: string; title: string; count: number }[];
}) {
  const { profile } = useApp(),
    lang = profile.language,
    c = (key: string) => friendCopy(lang, key),
    tr = useInterfaceCopy();
  const { state, userId, error, reload } = useCommunity();
  useFocusEffect(
    useCallback(() => {
      void reload(undefined, false);
      const timer = setInterval(() => void reload(undefined, false), 30000);
      return () => clearInterval(timer);
    }, [reload]),
  );
  const own = (post: Post) => post.author === userId;
  const participated = visibleTopics(state, verse?.id).filter(
    (topic) => own(topic) || topic.replies.some(own),
  );
  const saved = useSavedDiscussions(userId);
  const participatedIds = new Set(participated.map((topic) => topic.id));
  const savedIds = new Set(saved.topics.map((topic) => topic.id));
  const savedOnly = saved.topics.filter(
    (topic) => !participatedIds.has(topic.id) && (!verse || topic.verseId === verse.id),
  );
  const topics = [...savedOnly, ...participated];
  const unreadByTopic = new Map(unread.map((item) => [item.id, item.count]));
  const otherUnread = unread.filter((item) => item.count > 0 && !topics.some((topic) => topic.id === item.id));
  const unreadLabel = (count: number) => `${tr("Unread")} · ${count.toLocaleString(lang)}`;
  // Your own discussions still waiting for the check, visible only to you.
  const waiting = state.topics.filter(
    (topic) => own(topic) && topic.status === "pending",
  );
  return (
    <>
      <Text style={s.intro}>
        {c("Talk together about a verse or anything on your heart.")}
      </Text>
      <Button compact icon="create-outline" title={c("Start a discussion")} onPress={onStart} />
      {verse && (
        <Chip title={`${verse.reference} ×`} selected onPress={onClearVerse} />
      )}
      <Notice text={error ? tr(error) : c(saved.error)} />
      {otherUnread.map((item) => {
        const label = unreadLabel(item.count);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={`${item.title}. ${label}`}
            onPress={() => onOpen(item.id)}
            style={({ pressed }) => [s.unreadRow, pressed && s.pressed]}
          >
            <Text style={s.unreadRowTitle}>{item.title}</Text>
            <DiscussionUnreadBadge label={label} />
          </Pressable>
        );
      })}
      {waiting.map((topic) => (
        <DiscussionCard
          key={topic.id}
          topic={topic}
          tag={c("Being checked")}
          onPress={() => onOpen(topic.id)}
        />
      ))}
      {topics.map((topic) => {
        const count = unreadByTopic.get(topic.id) ?? 0;
        const replies = topic.replies.filter((r) =>
          canReadPost(state, r),
        ).length;
        return (
          <DiscussionCard
            key={topic.id}
            topic={topic}
            tag={topic.reference || c("Discussion")}
            saved={savedIds.has(topic.id)}
            unreadLabel={count > 0 ? unreadLabel(count) : undefined}
            detail={participatedIds.has(topic.id) ? replyCount(lang, replies) : undefined}
            onPress={() => onOpen(topic.id)}
          />
        );
      })}
      {saved.hasMore && (
        <TextAction title={c("More saved discussions")} disabled={saved.loadingMore}
          onPress={() => void saved.loadMore()} />
      )}
      {!topics.length && !waiting.length && !otherUnread.length && !error && !saved.error && (
        <Body>{c("Discussions you start, reply to, or save will appear here.")}</Body>
      )}
    </>
  );
}

// Compact cards for the discussion lists in Your people.
function DiscussionCard({
  topic,
  tag,
  detail,
  unreadLabel,
  saved,
  onPress,
}: {
  topic: Topic;
  tag: string;
  detail?: string;
  unreadLabel?: string;
  saved?: boolean;
  onPress: () => void;
}) {
  const { profile } = useApp();
  const theme = roomTheme(topic.id);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[topic.title, unreadLabel, topic.body, saved && friendCopy(profile.language, "Saved")]
        .filter(Boolean).join(". ")}
      onPress={onPress}
      style={({ pressed }) => [
        s.card,
        { backgroundColor: theme.tint },
        unreadLabel && s.unreadCard,
        pressed && s.pressed,
      ]}
    >
      <View style={s.cardTop}>
        <View style={s.tag}>
          <View style={[s.dot, { backgroundColor: theme.dot }]} />
          <Text numberOfLines={1} style={s.tagText}>
            {tag}
          </Text>
        </View>
        {(unreadLabel || detail || saved) && (
          <View style={s.cardMeta}>
            {unreadLabel ? <DiscussionUnreadBadge label={unreadLabel} />
              : detail && <Text style={s.detail}>{detail}</Text>}
            {saved && <Ionicons name="bookmark" color={colors.goldInk} size={16} accessible={false} />}
          </View>
        )}
      </View>
      <Text style={s.title}>{topic.title}</Text>
      <Text numberOfLines={2} style={s.preview}>
        {topic.body}
      </Text>
      <Text style={s.by}>
        {friendCopy(profile.language, "Started by")} {topic.name}
      </Text>
    </Pressable>
  );
}

function DiscussionUnreadBadge({ label }: { label: string }) {
  return (
    <View style={s.unreadBadge}>
      <Ionicons name="chatbubble" size={13} color={colors.paper} accessible={false} />
      <Text style={s.unreadBadgeText}>{label}</Text>
    </View>
  );
}

// One discussion, full screen: the opening words first, then the replies.
export function DiscussionComments({
  topicId,
  myName,
  onBack,
}: {
  topicId: string;
  myName: string;
  onBack: () => void;
}) {
  const { profile } = useApp(),
    lang = profile.language,
    c = (key: string) => friendCopy(lang, key),
    tr = useInterfaceCopy(),
    helpPlace = useHelpPlace();
  const { state, userId, busy, error, reload, perform, moderate } =
    useCommunity();
  const [notice, setNotice] = useState(""),
    [draft, setDraft] = useState(""),
    [selected, setSelected] = useState<string | null>(null),
    [support, setSupport] = useState(false),
    [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let alive = true;
    void reload(topicId, false).then(() => {
      if (alive) setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, [reload, topicId, userId]);
  const topic = state.topics.find((item) => item.id === topicId);
  const publicTopic = !!topic && canReadPost(state, topic);
  const interactions = useDiscussionInteractions(userId, publicTopic ? [topicId] : []);
  const own = (post: Post) => post.author === userId;
  const recent = topic?.replies.filter((post) => own(post) || canReadPost(state, post)) ?? [];
  const recentPublic = recent.filter((post) => post.status === "approved");
  const recentCursor = recentPublic.length >= 100 ? recentPublic.at(-100)?.id : undefined;
  const [before, setBefore] = useState<string | null>(null);
  const [archive, setArchive] = useState<{
    before: string;
    owner: string;
    topicId: string;
    comments: Post[];
    nextCursor: string | null;
  } | null>(null);
  const [archiveError, setArchiveError] = useState(false);
  useFocusEffect(useCallback(() => {
    if (!backend || !before || !userId) return;
    const client = backend;
    const cursor = before;
    const owner = userId;
    let active = true;
    let requested = 0;
    async function refresh() {
      const current = ++requested;
      const { data, error: failure } = await client.rpc("community_older_comments", {
        p_topic: topicId,
        p_before: cursor,
      });
      if (!active || current !== requested) return;
      setArchiveError(!!failure);
      if (!failure) setArchive({ before: cursor, owner, topicId, comments: data.comments, nextCursor: data.nextCursor });
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 8000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [before, topicId, userId]));
  const older = before && archive?.before === before && archive.topicId === topicId && archive.owner === userId
    ? archive : null;
  const comments = before ? older?.comments.filter((post) => canReadPost(state, post)) ?? [] : recent;
  const nextBefore = before ? older?.nextCursor : recentCursor;
  const commentIds = comments.filter((post) => !own(post) && post.status === "approved")
    .map((post) => post.id).join(",");
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(() => void reload(topicId, false), 8000);
      return () => clearInterval(timer);
    }, [reload, topicId]),
  );
  const translationItems = topic ? [
    { id: "title", reference: topic.id, text: topic.title, source: "community_title" as const },
    ...[topic, ...comments].map((post) => ({
      id: post.id, text: post.body, source: "community_body" as const,
    })),
  ] : [];
  const { translations, unavailable } = useConversationTranslations(translationItems, lang);
  async function submitComment() {
    const text = draft.trim();
    if (!text || busy) return;
    setNotice("");
    if (await perform({ type: "reply", topicId, body: text, perspective: OPEN }, myName)) {
      setDraft("");
      setBefore(null);
      setArchiveError(false);
      setSupport(needsSupport(text));
    }
  }
  function actions(post: Post, opening = false) {
    const isOwn = own(post);
    if (isOwn && opening && post.status !== "pending") return null;
    const close = () => setSelected(null);
    return <>
      <Pressable accessibilityRole="button" accessibilityLabel={c("More")}
        accessibilityState={{ expanded: selected === post.id }}
        style={s.commentMenu} onPress={() => setSelected(selected === post.id ? null : post.id)}>
        <Ionicons name="ellipsis-horizontal" color={colors.muted} size={20} />
      </Pressable>
      {selected === post.id && (isOwn ? (
        <View style={s.commentActions}>
          {post.status === "pending" && <TextAction title={c("Check again")} disabled={busy}
            onPress={() => { close(); void moderate(post.id); }} />}
          {!opening && <TextAction title={c("Delete comment")} disabled={busy}
            onPress={() => { close(); void perform({ type: "delete", postId: post.id }); }} />}
        </View>
      ) : (
        <OthersActions busy={busy} c={c} onCancel={close}
          onReport={(reason) => void perform({ type: "report", postId: post.id, reason }).then((ok) => {
            if (ok) { close(); setNotice("Report sent"); }
          })}
          onBlock={() => void perform({ type: "block", author: post.author }).then((ok) => {
            if (ok) { close(); setNotice("Member blocked"); }
          })} />
      ))}
    </>;
  }
  function moderationNote(post: Post) {
    if (post.status === "pending") return c("Being checked. Only you can see this for now.");
    if (post.status === "removed") return c("Not published.");
    return "";
  }
  return (
    <Screen back home keyboard onBack={onBack}>
      <DiscussionReadReceipt topicId={topicId} commentIds={commentIds} />
      {topic ? (
        <>
          <View style={s.openingPost}>
            <Text style={s.commentAuthor}>{topic.name}</Text>
            <TranslatedText heading language={lang} original={topic.title}
              translation={translations.title} style={s.forumTitle} />
            <TranslatedText language={lang} original={topic.body}
              translation={translations[topic.id]} style={s.commentBody} />
            <DiscussionVerse id={topic.verseId} reference={topic.reference} fallbackTitle={topic.title} />
            {!!moderationNote(topic) && <Body small>{moderationNote(topic)}</Body>}
            {actions(topic, true)}
            {publicTopic && <DiscussionPostActions topic={topic} interactions={interactions} />}
            {!!interactions.error && <Notice text={c(interactions.error)} />}
          </View>
          <Heading>{tr("Comments")}</Heading>
          {unavailable && <Body small>{translationCopy(lang, "unavailable")}</Body>}
          {(nextBefore || before) && (
            <View style={s.commentActions}>
              {nextBefore && <TextAction icon="arrow-up-outline" title={c("Older comments")} onPress={() => {
                setArchiveError(false);
                setBefore(nextBefore);
              }} />}
              {before && <TextAction icon="arrow-down-outline" title={c("Recent comments")} onPress={() => {
                setArchiveError(false);
                setBefore(null);
              }} />}
            </View>
          )}
          {before && archiveError && <Notice text={c("Could not load older comments.")} />}
          {before && !archiveError && !older && <Body small>{c("Loading discussions…")}</Body>}
          {(!before || older) && !comments.length && <Body small>{c("No comments yet.")}</Body>}
          {comments.map((post) => (
            <View key={post.id} style={s.comment}>
              <Text style={s.commentAuthor}>{post.name}</Text>
              <TranslatedText language={lang} original={post.body}
                translation={translations[post.id]} style={s.commentBody} />
              {!!moderationNote(post) && <Body small>{moderationNote(post)}</Body>}
              {actions(post)}
            </View>
          ))}
          {topic.status === "approved" && (
            <>
              <Field label={c("Write a comment")} value={draft} onChangeText={setDraft}
                multiline maxLength={2000} />
              <Button title={c("Post comment")} disabled={busy || !draft.trim()}
                onPress={() => void submitComment()} />
            </>
          )}
        </>
      ) : <Body>{loaded ? c("This discussion is no longer available.") : c("Loading discussions…")}</Body>}
      <Notice text={error ? tr(error) : notice ? c(notice) : ""} />
      {support && <Body small>{copy(lang, "supportDesc")} {helplineText(helpPlace)}</Body>}
    </Screen>
  );
}

function DiscussionReadReceipt({ topicId, commentIds }: { topicId: string; commentIds: string }) {
  useFocusEffect(useCallback(() => {
    if (commentIds) void markDiscussionCommentsRead(topicId, commentIds.split(",")).catch(() => {});
  }, [commentIds, topicId]));
  return null;
}

// What you can do about someone else's message.
function OthersActions({
  busy,
  c,
  onReport,
  onBlock,
  onCancel,
}: {
  busy: boolean;
  c: (key: string) => string;
  onReport: (reason: string) => void;
  onBlock: () => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<"report" | "block" | null>(null),
    [reason, setReason] = useState("");
  if (mode === "report")
    return (
      <>
        <Field
          label={c("Reason for report")}
          value={reason}
          onChangeText={setReason}
          maxLength={500}
        />
        <Button
          title={c("Report")}
          disabled={busy || reason.trim().length < 3}
          onPress={() => onReport(reason)}
        />
        <TextAction title={c("Cancel")} onPress={onCancel} />
      </>
    );
  if (mode === "block")
    return (
      <>
        <Body>
          {c("Block this member?")}{" "}
          {c("You will stop seeing what this member writes in discussions.")}
        </Body>
        <Button title={c("Block")} disabled={busy} onPress={onBlock} />
        <TextAction title={c("Cancel")} onPress={onCancel} />
      </>
    );
  return (
    <View style={{ flexDirection: "row", gap: 16, flexWrap: "wrap" }}>
      <TextAction title={c("Report")} onPress={() => setMode("report")} />
      <TextAction title={c("Block")} onPress={() => setMode("block")} />
    </View>
  );
}

// Starting a discussion: a title and your first words.
export function StartDiscussion({
  myName,
  initialTitle,
  verse,
  onDone,
  onBack,
}: {
  myName: string;
  initialTitle: string;
  verse?: { id: string; reference: string } | null;
  // Called with true once the discussion was sent.
  onDone: () => void;
  onBack: () => void;
}) {
  const { profile } = useApp(),
    c = (key: string) => friendCopy(profile.language, key),
    tr = useInterfaceCopy();
  const { busy, error, perform } = useCommunity();
  useEffect(() => () => clearStudyDiscussionTopic(), []);
  const [title, setTitle] = useState(initialTitle),
    [body, setBody] = useState(getStudyDiscussionBody());
  return (
    <Screen>
      <TextAction icon="chevron-back" title={c("Back")} onPress={onBack} />
      <Heading>{c("Start a discussion")}</Heading>
      <Text style={s.intro}>
        {c(
          "After a safety check, everyone in the community can read and reply.",
        )}
      </Text>
      {verse && (
        <Text style={s.verse}>
          {c("About")} {verse.reference}
        </Text>
      )}
      <Notice text={error ? tr(error) : ""} />
      <Field
        label={c("Title")}
        value={title}
        onChangeText={setTitle}
        maxLength={100}
      />
      <Field
        label={c("What would you like to talk about?")}
        multiline
        value={body}
        onChangeText={setBody}
        maxLength={2000}
      />
      <Button
        title={c("Start a discussion")}
        disabled={busy || !title.trim() || !body.trim()}
        onPress={() =>
          void perform(
            {
              type: "topic",
              title,
              body,
              perspective: OPEN,
              verseId: verse?.id,
              reference: verse?.reference,
            },
            myName,
          ).then((ok) => {
            if (ok) onDone();
          })
        }
      />
      <HelpLine />
    </Screen>
  );
}

const s = StyleSheet.create({
  openingPost: { gap: 10, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 14 },
  forumTitle: { color: colors.ink, fontFamily: serif, fontSize: 27, lineHeight: 35 },
  comment: { gap: 6, borderLeftWidth: 1, borderLeftColor: colors.line, paddingLeft: 14, marginLeft: 5 },
  commentAuthor: { color: colors.gold, fontSize: 14, fontWeight: "600" },
  commentBody: { color: colors.ink, fontSize: 16, lineHeight: 24 },
  commentMenu: { alignSelf: "flex-start", minWidth: 44, minHeight: 34, justifyContent: "center" },
  commentActions: { flexDirection: "row", gap: 12, flexWrap: "wrap" },

  intro: { fontSize: 14, lineHeight: 20, color: colors.muted },
  verse: { fontSize: 14, fontWeight: "700", color: colors.goldInk },
  card: {
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "transparent",
    boxShadow: "0px 8px 20px rgba(48,44,40,0.07)",
  },
  unreadCard: { borderColor: colors.gold + "80" },
  pressed: { opacity: 0.85 },
  cardMeta: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  cardTop: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  unreadRow: {
    minHeight: 44,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.gold + "80",
    backgroundColor: colors.white,
  },
  unreadRowTitle: { color: colors.ink, fontSize: 15, fontWeight: "600", flexShrink: 1 },
  unreadBadge: {
    minHeight: 26,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: colors.goldInk,
  },
  unreadBadgeText: { color: colors.paper, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  tag: {
    flexShrink: 1,
    minHeight: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.28)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  tagText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: "700",
    color: colors.ink,
  },
  detail: { fontSize: 12, fontWeight: "600", color: colors.muted },
  title: { fontFamily: serif, fontSize: 21, lineHeight: 26, color: colors.ink },
  preview: { fontSize: 14, lineHeight: 20, color: colors.ink },
  by: { fontSize: 12, color: colors.muted },
});
