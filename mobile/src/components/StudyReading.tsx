import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LetterSurface, letter, serif } from "./quiet-ui";
import type { ReadingVerse } from "../lib/bible";
import type { StudyChapter } from "../lib/chapter-study";
import type { Language } from "../lib/content";
import copy from "../lib/chapter-study-copy.json";
import markCopy from "../lib/study-marks-copy.json";
import {
  saveStudyMark,
  studyMarks,
  type StudyMark,
  type StudyMarkKind,
} from "../lib/study-marks";
import { useCommunity } from "../lib/discussion-state";
import { requireProAction } from "../lib/membership";

/** Both scopes share the paper reading surface; a long chapter stays compact. */
type ReadingProps = {
  verse: ReadingVerse;
  chapter?: StudyChapter;
  language: Language;
  revision?: number;
};
export default function StudyReading(props: ReadingProps) {
  const { userId } = useCommunity();
  return (
    <ReadingSurface
      key={`${userId}:${props.verse.id}:${props.chapter?.noteId ?? "verse"}`}
      {...props}
      userId={userId}
    />
  );
}
function ReadingSurface({
  verse,
  chapter,
  language,
  userId,
  revision = 0,
}: ReadingProps & { userId: string | null }) {
  const [expanded, setExpanded] = useState(false);
  const allRows = chapter?.verses ?? [verse];
  const key = JSON.stringify(allRows.map((row) => row.id));
  const [snapshot, setSnapshot] = useState<{
    owner: string;
    key: string;
    marks: StudyMark[];
  } | null>(null);
  const [selected, setSelected] = useState<string | null>(
    chapter ? null : verse.id,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const sequence = useRef(0);
  const working = useRef(false);
  const m = markCopy[language];
  const ready = snapshot?.owner === userId && snapshot?.key === key;
  const marks = ready ? snapshot.marks : [];
  useEffect(() => {
    const lifecycle = sequence;
    const ticket = ++sequence.current;
    if (!userId) return;
    studyMarks<StudyMark[]>("passage", { verses: JSON.parse(key) })
      .then((marks) => {
        if (ticket === sequence.current) {
          setSnapshot({ owner: userId, key, marks });
          setError("");
          setBusy(false);
        }
      })
      .catch(() => {
        if (ticket === sequence.current) {
          setError(m.loadError);
          setBusy(false);
        }
      });
    return () => {
      ++lifecycle.current;
      working.current = false;
    };
  }, [userId, key, revision, attempt, m.loadError]);
  const has = (id: string, kind: StudyMarkKind) =>
    marks.some((mark) => mark.verse === id && mark.kind === kind);
  const picked = allRows.find((row) => row.id === selected);
  async function toggle(kind: StudyMarkKind) {
    if (!picked || !ready || !userId || working.current) return;
    working.current = true;
    const ticket = sequence.current;
    const removing = has(picked.id, kind);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (
        !removing &&
        !(await requireProAction(
          () => {},
          () => ticket === sequence.current,
        ))
      )
        return;
      if (ticket !== sequence.current) return;
      const result = removing
        ? await studyMarks<null>("remove", { verse: picked.id, kind })
        : await saveStudyMark(picked, kind);
      if (ticket !== sequence.current) return;
      setSnapshot((old) =>
        old && old.owner === userId && old.key === key
          ? {
              ...old,
              marks: [
                ...old.marks.filter(
                  (mark) => !(mark.verse === picked.id && mark.kind === kind),
                ),
                ...(result ? [result] : []),
              ],
            }
          : old,
      );
      setNotice(removing ? m.removed : m.savedNotice);
    } catch {
      if (ticket === sequence.current) setError(m.error);
    } finally {
      if (ticket === sequence.current) {
        working.current = false;
        setBusy(false);
      }
    }
  }
  const rows = chapter
    ? chapter.verses.slice(0, expanded ? undefined : 4)
    : [verse];
  const c = copy[language];
  const controls = () =>
    picked && (
      <>
        {chapter && <Text style={s.picked}>{picked.reference}</Text>}
        {
          <View style={s.actions}>
            {(["saved", "highlight"] as const).map((kind) => (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={
                  kind === "saved"
                    ? has(picked.id, kind)
                      ? m.unsave
                      : m.save
                    : has(picked.id, kind)
                      ? m.unhighlight
                      : m.highlight
                }
                accessibilityState={{
                  selected: has(picked.id, kind),
                  disabled: !ready || busy,
                }}
                disabled={!ready || busy}
                onPress={() => void toggle(kind)}
                style={[s.action, s.markAction]}
              >
                <Ionicons
                  name={
                    kind === "saved"
                      ? has(picked.id, kind)
                        ? "bookmark"
                        : "bookmark-outline"
                      : "color-fill-outline"
                  }
                  size={19}
                  color={letter.gold}
                />
                <Text style={s.label}>
                  {kind === "saved"
                    ? has(picked.id, kind)
                      ? m.unsave
                      : m.save
                    : has(picked.id, kind)
                      ? m.unhighlight
                      : m.highlight}
                </Text>
              </Pressable>
            ))}
            {(busy || (!ready && !error)) && (
              <ActivityIndicator
                accessibilityLabel={m.loading}
                color={letter.gold}
              />
            )}
            {chapter && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={m.close}
                onPress={() => setSelected(null)}
                style={s.action}
              >
                <Ionicons name="close" size={19} color={letter.muted} />
              </Pressable>
            )}
          </View>
        }
        {!!notice && (
          <Text accessibilityLiveRegion="polite" style={s.edition}>
            {notice}
          </Text>
        )}
        {!!error && (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
            style={s.more}
          >
            <Text style={s.edition}>
              {error} · {c.retry}
            </Text>
          </Pressable>
        )}
      </>
    );
  return (
    <LetterSurface>
      <View style={s.paper}>
        <Text style={s.reference}>{chapter?.reference ?? verse.reference}</Text>
        {chapter && <Text style={s.edition}>{m.hint}</Text>}
        {rows.map((row) => (
          <View key={row.id} style={s.verseBlock}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${row.reference}. ${row.text}`}
              accessibilityHint={m.choose}
              accessibilityState={{
                selected: row.id === selected,
                disabled: busy,
              }}
              disabled={busy}
              onPress={() => {
                setSelected(row.id);
                setNotice("");
              }}
              style={s.verseTarget}
            >
              <Text selectable={false} style={s.scripture}>
                {chapter && (
                  <Text style={s.number}>
                    {row.id.split(".").pop()}
                    {has(row.id, "saved") ? " ▪" : ""}{" "}
                  </Text>
                )}
                <Text
                  style={has(row.id, "highlight") ? s.highlight : undefined}
                >
                  {row.text}
                </Text>
              </Text>
            </Pressable>
            {row.id === selected && picked && controls()}
          </View>
        ))}
        {chapter && chapter.verses.length > 4 && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            onPress={() => setExpanded(!expanded)}
            style={s.more}
          >
            <Text style={s.label}>
              {expanded
                ? c.showLess
                : c.showAll.replace("{count}", String(chapter.verses.length))}
            </Text>
            <Ionicons
              name={expanded ? "chevron-up" : "chevron-down"}
              size={16}
              color={letter.gold}
            />
          </Pressable>
        )}
        <Text style={s.edition}>{verse.editionName}</Text>
      </View>
    </LetterSurface>
  );
}
const s = StyleSheet.create({
  actions: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  markAction: { flex: 1, minWidth: 0 },
  action: {
    minHeight: 44,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  picked: { color: letter.muted, fontSize: 13 },
  highlight: { backgroundColor: "#D8B66B66", color: letter.ink },
  verseBlock: { gap: 4 },
  verseTarget: { minHeight: 44, paddingVertical: 4 },
  paper: {
    padding: 24,
    gap: 16,
    backgroundColor: letter.paper,
    borderRadius: 24,
  },
  reference: { color: letter.gold, fontSize: 14, fontWeight: "600" },
  scripture: {
    color: letter.ink,
    fontFamily: serif,
    fontSize: 24,
    lineHeight: 38,
  },
  number: { color: letter.gold, fontSize: 14, fontFamily: undefined },
  edition: { color: letter.muted, fontSize: 12, lineHeight: 19 },
  more: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  label: { color: letter.gold, fontSize: 15, fontWeight: "600", flexShrink: 1 },
});
