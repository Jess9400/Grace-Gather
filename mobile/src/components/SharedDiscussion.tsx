import { campaignView, campaignEvent, campaignStore } from "../lib/campaign";
import { useEffect, useState } from "react";
import { Keyboard, Platform, View } from "react-native";
import { router } from "expo-router";
import { requireBackend } from "../lib/backend";
import { useFirstLanguage } from "../lib/first-language";
import { friendCopy } from "../lib/friends-copy";
import { interfaceCopy } from "../lib/interface-copy";
import { label } from "../lib/labels";
import { useApp } from "../lib/state";
import {
  Body,
  Button,
  Card,
  External,
  Field,
  colors,
  serif,
  Screen,
  Subheading,
} from "./quiet-ui";
import { TranslatedText } from "./TranslatedText";
import {
  translationCopy,
  useConversationTranslations,
} from "../lib/conversation-translations";
import PreviewDialog from "./PreviewDialog";
import { saveCommentDraft } from "../lib/comment-draft";
import { readCommentPages } from "../lib/comment-pages";
import BrandMark from "./BrandMark";
import DiscussionVerse from "./DiscussionVerse";

type Page = {
  title: string;
  body: string;
  verseId: string | null;
  reference: string | null;
  comments: { id: string; body: string }[];
  nextCursor: string | null;
};

export default function SharedDiscussion({ topic }: { topic: string }) {
  const { profile } = useApp();
  const language = useFirstLanguage(profile);
  const c = (key: string) => friendCopy(language, key);
  const [draft, setDraft] = useState("");
  const [joining, setJoining] = useState(false);
  const [olderError, setOlderError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<Page | null | "loading" | "error">(
    "loading",
  );

  useEffect(() => {
    let active = true;
    async function load(before: string | null): Promise<Page | null> {
      const { data, error } = await requireBackend().rpc("shared_discussion", {
        p_topic: topic,
        p_before: before,
      });
      if (error) throw error;
      return data;
    }
    async function read() {
      setOlderError(false);
      const first = await load(null);
      if (!active) return;
      setPage(first);
      if (first) campaignView(topic);
      if (!first?.nextCursor) return;
      try {
        const older = await readCommentPages<Page["comments"][number]>(
          first.nextCursor,
          async (cursor) => {
            const next = await load(cursor);
            if (!next) {
              if (active) setPage(null);
              throw new Error("Discussion unavailable");
            }
            return next;
          },
          () => active,
        );
        if (active)
          setPage({
            ...first,
            comments: [...older, ...first.comments],
            nextCursor: null,
          });
      } catch {
        if (active) setOlderError(true);
      }
    }
    void read().catch(() => {
      if (active) setPage("error");
    });
    return () => {
      active = false;
    };
  }, [topic, attempt]);

  const { translations, unavailable } = useConversationTranslations(
    page && typeof page === "object"
      ? [
          {
            id: "title",
            reference: topic,
            source: "community_title",
            text: page.title,
          },
          { id: topic, source: "community_body", text: page.body },
          ...page.comments.map(({ id, body }) => ({
            id,
            source: "community_body" as const,
            text: body,
          })),
        ]
      : [],
    language,
    topic,
  );
  const translated = (id: string, original: string, heading = false) => (
    <TranslatedText
      original={original}
      translation={translations[id]}
      language={language}
      heading={heading}
      style={
        heading
          ? {
              fontFamily: serif,
              fontSize: 32,
              lineHeight: 39,
              color: colors.ink,
            }
          : { fontSize: 16, lineHeight: 25, color: colors.ink }
      }
    />
  );
  const close = () => setJoining(false);
  return (
    <Screen header={false} keyboard>
      <View style={{ alignItems: "center", gap: 8 }}>
        <BrandMark size={48} />
        <Body small>GRACE &amp; GATHER</Body>
      </View>
      {page === "loading" ? (
        <Body>{c("Loading discussions…")}</Body>
      ) : page === "error" ? (
        <>
          <Body>{c("Could not load this discussion.")}</Body>
          <Button
            secondary
            title={interfaceCopy(language, "Retry")}
            onPress={() => setAttempt((n) => n + 1)}
          />
        </>
      ) : !page ? (
        <Body>{c("This discussion is no longer available.")}</Body>
      ) : (
        <>
          <Card>
            {translated("title", page.title, true)}
            {translated(topic, page.body)}
            <DiscussionVerse
              id={page.verseId ?? undefined}
              reference={page.reference ?? undefined}
              fallbackTitle={page.title}
            />
          </Card>
          {unavailable && (
            <Body small>{translationCopy(language, "unavailable")}</Body>
          )}
          <Subheading>{interfaceCopy(language, "Comments")}</Subheading>
          {olderError ? (
            <>
              <Body small>{c("Could not load older comments.")}</Body>
              <Button
                secondary
                title={interfaceCopy(language, "Retry")}
                onPress={() => setAttempt((n) => n + 1)}
              />
            </>
          ) : (
            page.nextCursor && (
              <Body small>{interfaceCopy(language, "Loading")}</Body>
            )
          )}
          {!page.comments.length && <Body small>{c("No comments yet.")}</Body>}
          {page.comments.map((comment) => (
            <Card key={comment.id}>{translated(comment.id, comment.body)}</Card>
          ))}
          <Field
            label={c("Write a comment")}
            multiline
            maxLength={2000}
            value={draft}
            onChangeText={setDraft}
          />
          <Button
            title={c("Comment")}
            disabled={!draft.trim()}
            onPress={() => {
              Keyboard.dismiss();
              campaignEvent("attempt", topic);
              setJoining(true);
            }}
          />
          <PreviewDialog
            visible={joining}
            onClose={close}
            closeLabel={interfaceCopy(language, "Cancel")}
          >
            <Subheading>{c("Sign in to comment")}</Subheading>
            <Body>
              {c(
                "Your comment is still a draft. You can review it before posting.",
              )}
            </Body>
            <Button
              title={label(language, "signInOrJoin")}
              onPress={() => {
                campaignEvent("signin", topic);
                saveCommentDraft(topic, draft);
                close();
                router.replace({
                  pathname: "/sign-in",
                  params: { discussion: topic },
                });
              }}
            />
            {Platform.OS === "web" && (
              <External
                title={label(language, "getApp")}
                url={campaignStore(topic)}
              />
            )}
            <Button
              secondary
              title={interfaceCopy(language, "Cancel")}
              onPress={close}
            />
          </PreviewDialog>
        </>
      )}
    </Screen>
  );
}
