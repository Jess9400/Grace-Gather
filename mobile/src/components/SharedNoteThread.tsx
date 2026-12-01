import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Body, colors } from "./quiet-ui";
import { NoteAuthor, NoteBox } from "./NoteBox";
import { StudyAction } from "./StudyControls";
import {
  studyNotebook,
  type SharedStudyNote,
  type StudyComment,
} from "../lib/study-notebook";
import { collaborationCopy } from "../lib/study-collaboration-copy";
import {
  setStudyDiscussionTopic,
  setStudyDiscussionBody,
} from "../lib/study-discussion-draft";
import type { Language } from "../lib/content";
export default function SharedNoteThread({
  note,
  invitation,
  language,
  onPublic,
  onUnshare,
  initiallyExpanded = false,
  detail,
}: {
  note: SharedStudyNote;
  invitation: string;
  language: Language;
  onPublic?: () => void;
  onUnshare?: () => void;
  initiallyExpanded?: boolean;
  /** Shown under the author, e.g. "Psalms 46 · Shared with Jay". */
  detail?: string;
}) {
  const c = collaborationCopy(language);
  const [rows, setRows] = useState<StudyComment[]>([]),
    [body, setBody] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false),
    [more, setMore] = useState(false),
    [publish, setPublish] = useState(false),
    [expanded, setExpanded] = useState(initiallyExpanded),
    [menu, setMenu] = useState(false);
  const load = useCallback(
    async (offset = 0) => {
      const next = await studyNotebook<StudyComment[]>("comments", {
        invitation,
        note: note.id,
        offset,
      });
      setRows((old) => (offset ? [...old, ...next] : next));
      setMore(next.length === 50);
    },
    [invitation, note.id],
  );
  useEffect(() => {
    if (!expanded) return;
    let live = true;
    async function refresh() {
      try {
        const next = await studyNotebook<StudyComment[]>("comments", {
          invitation,
          note: note.id,
        });
        if (live) {
          setRows(next);
          setMore(next.length === 50);
          setError(false);
        }
      } catch {
        if (live) setError(true);
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [invitation, note.id, expanded]);
  async function comment() {
    if (busy || !body.trim()) return;
    setBusy(true);
    setError(false);
    try {
      await studyNotebook("comment", { invitation, note: note.id, body });
      setBody("");
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  // The note is one box: who wrote it, the note, then its comment count.
  // Comments follow underneath as smaller bubbles, so each starts clearly.
  return (
    <View style={{ gap: 12 }}>
      <NoteBox>
        <NoteAuthor
          name={note.mine ? c.you : note.name}
          detail={detail ?? note.reference}
        />
        <Text style={{ color: colors.ink, fontSize: 17, lineHeight: 25 }}>
          {note.body}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: -8,
            borderTopWidth: 1,
            borderColor: colors.line,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={{
              minHeight: 44,
              flexDirection: "row",
              alignItems: "center",
              gap: 8,
            }}
          >
            <Ionicons
              name="chatbubble-outline"
              size={18}
              color={colors.goldInk}
            />
            <Text style={{ color: colors.goldInk, fontSize: 14 }}>
              {c.comments}
              {rows.length ? ` · ${rows.length}` : ""}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={14}
              color={colors.goldInk}
            />
          </Pressable>
          {note.mine && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={c.noteOptions}
              accessibilityState={{ expanded: menu }}
              onPress={() => {
                setMenu(!menu);
                setPublish(false);
              }}
              style={{
                width: 44,
                height: 44,
                marginRight: -10,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons
                name="ellipsis-horizontal"
                size={20}
                color={colors.muted}
              />
            </Pressable>
          )}
        </View>
      </NoteBox>
      {expanded && (
        <>
          {rows.map((row) => (
            <View
              key={row.id}
              style={{ flexDirection: "row", gap: 10, paddingLeft: 14 }}
            >
              <View
                style={{
                  flex: 1,
                  gap: 6,
                  padding: 12,
                  borderRadius: 14,
                  borderTopLeftRadius: 4,
                  backgroundColor: colors.pale,
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <NoteAuthor small name={row.mine ? c.you : row.name} />
                  </View>
                  {row.mine && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={c.deleteComment}
                      disabled={busy}
                      onPress={() => {
                        setBusy(true);
                        void studyNotebook("delete_comment", {
                          invitation,
                          note: note.id,
                          comment: row.id,
                        })
                          .then(() => load())
                          .catch(() => setError(true))
                          .finally(() => setBusy(false));
                      }}
                      style={{
                        width: 36,
                        height: 36,
                        margin: -6,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={17}
                        color={colors.muted}
                      />
                    </Pressable>
                  )}
                </View>
                <Text
                  style={{ color: colors.ink, fontSize: 16, lineHeight: 23 }}
                >
                  {row.body}
                </Text>
              </View>
            </View>
          ))}
          {!rows.length && !error && <Body small>{c.empty}</Body>}
          {more && (
            <StudyAction
              secondary
              title="…"
              onPress={() => void load(rows.length).catch(() => setError(true))}
            />
          )}
          <TextInput
            multiline
            value={body}
            onChangeText={setBody}
            maxLength={4000}
            placeholder={c.comment}
            accessibilityLabel={c.comment}
            placeholderTextColor={colors.muted}
            editable={!busy}
            style={{
              color: colors.ink,
              padding: 12,
              minHeight: 65,
              maxHeight: 160,
              fontSize: 16,
              backgroundColor: colors.white,
              borderRadius: 12,
            }}
          />
          <StudyAction
            title={c.send}
            loading={busy}
            disabled={!body.trim() || busy}
            onPress={() => void comment()}
          />
          {error && <Body small>{c.error}</Body>}
        </>
      )}
      {note.mine && menu && (
        <View style={{ gap: 8 }}>
          <StudyAction
            secondary
            title={c.public}
            onPress={() => setPublish(!publish)}
          />
          {onUnshare && (
            <StudyAction secondary title={c.leave} onPress={onUnshare} />
          )}
        </View>
      )}
      {publish && (
        <>
          <Body small>{c.publicNotice}</Body>
          <StudyAction
            title={c.public}
            onPress={() => {
              setStudyDiscussionTopic(note.reference);
              setStudyDiscussionBody(note.body);
              onPublic?.();
              router.push({
                pathname: "/friends",
                params: {
                  view: "discussions",
                  compose: "1",
                  verse: note.verse,
                },
              });
            }}
          />
        </>
      )}
    </View>
  );
}
