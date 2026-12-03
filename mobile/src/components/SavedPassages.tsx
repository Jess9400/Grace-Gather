import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LetterSurface, colors, letter, serif } from "./quiet-ui";
import {
  studyMarks,
  type StudyMark,
  type StudyMarkKind,
} from "../lib/study-marks";
import { noteTimestamp } from "../lib/notebook-export";
import type { Language } from "../lib/content";
import copy from "../lib/study-marks-copy.json";
import notebookCopy from "../lib/notebook-copy.json";
import workspaceCopy from "../lib/study-workspace-copy.json";

/** Own-account bookmarks and highlights; authored notes remain a separate tab. */
export default function SavedPassages({
  kind,
  query,
  language,
  onOpenVerse,
}: {
  kind: StudyMarkKind;
  query: string;
  language: Language;
  onOpenVerse: (id: string) => void;
}) {
  const c = copy[language],
    n = notebookCopy[language],
    w = workspaceCopy[language];
  const [rows, setRows] = useState<StudyMark[]>([]);
  const [offset, setOffset] = useState(0);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const load = useCallback(
    async (page = 0) => {
      const ticket = ++generation.current;
      setBusy(true);
      setError(false);
      try {
        const next = await studyMarks<StudyMark[]>("list", {
          kind,
          search: query,
          offset: page,
        });
        if (ticket !== generation.current) return;
        setRows(next.slice(0, 10));
        setOffset(page);
        setMore(next.length > 10);
      } catch {
        if (ticket === generation.current) setError(true);
      } finally {
        if (ticket === generation.current) setBusy(false);
      }
    },
    [kind, query],
  );
  useEffect(() => {
    const lifecycle = generation;
    let live = true;
    void Promise.resolve().then(() => {
      if (live) return load();
    });
    return () => {
      live = false;
      ++lifecycle.current;
    };
  }, [load]);
  const remove = async (row: StudyMark) => {
    if (busy) return;
    const ticket = ++generation.current;
    setBusy(true);
    setError(false);
    try {
      await studyMarks("remove", { kind, verse: row.verse });
      if (ticket === generation.current)
        await load(rows.length === 1 && offset ? offset - 10 : offset);
    } catch {
      if (ticket === generation.current) {
        setError(true);
        setBusy(false);
      }
    }
  };
  return (
    <View style={s.list}>
      {rows.map((row) => (
        <LetterSurface key={row.id}>
          <View style={s.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={row.reference}
              onPress={() => onOpenVerse(row.verse)}
              style={s.open}
            >
              <View style={s.meta}>
                <Text style={s.reference}>{row.reference}</Text>
                <Text style={s.date}>
                  {noteTimestamp(row.created_at, language)}
                </Text>
              </View>
              <Text
                numberOfLines={5}
                style={[s.text, kind === "highlight" && s.highlight]}
              >
                {row.body}
              </Text>
              {!!row.edition && <Text style={s.edition}>{row.edition}</Text>}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${kind === "saved" ? c.unsave : c.unhighlight}: ${row.reference}`}
              disabled={busy}
              onPress={() => void remove(row)}
              style={s.icon}
            >
              <Ionicons
                name={kind === "saved" ? "bookmark" : "color-fill-outline"}
                size={20}
                color={letter.gold}
              />
            </Pressable>
          </View>
        </LetterSurface>
      ))}
      {busy && <ActivityIndicator color={colors.goldInk} />}
      {error && (
        <Pressable
          accessibilityRole="button"
          onPress={() => void load(offset)}
          style={s.retry}
        >
          <Text style={s.outside}>
            {c.loadError} · {w.tryAgain}
          </Text>
        </Pressable>
      )}
      {!busy && !error && !rows.length && (
        <Text style={s.outside}>
          {kind === "saved" ? c.emptySaved : c.emptyHighlights}
        </Text>
      )}
      {(offset > 0 || more) && (
        <View style={s.pages}>
          <Pressable
            accessibilityRole="button"
            disabled={busy || !offset}
            onPress={() => void load(offset - 10)}
            style={s.retry}
          >
            <Text style={[s.link, (busy || !offset) && s.disabled]}>
              {n.previous}
            </Text>
          </Pressable>
          <Text style={s.outside}>
            {n.page} {Math.floor(offset / 10) + 1}
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={busy || !more}
            onPress={() => void load(offset + 10)}
            style={s.retry}
          >
            <Text style={[s.link, (busy || !more) && s.disabled]}>
              {n.next}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  list: { gap: 16 },
  row: {
    backgroundColor: letter.paper,
    borderRadius: 18,
    padding: 18,
    gap: 4,
  },
  open: { gap: 10 },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 6,
    alignItems: "baseline",
  },
  reference: { color: letter.gold, fontSize: 15, fontWeight: "600" },
  date: { color: letter.muted, fontSize: 11, lineHeight: 17 },
  text: { color: letter.ink, fontFamily: serif, fontSize: 18, lineHeight: 28 },
  highlight: { backgroundColor: "#D8B66B55" },
  edition: { color: letter.muted, fontSize: 12, lineHeight: 19 },
  outside: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  icon: {
    alignSelf: "flex-end",
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  pages: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    justifyContent: "space-between",
    alignItems: "center",
  },
  retry: { minHeight: 44, justifyContent: "center" },
  link: { color: colors.goldInk, fontSize: 14, fontWeight: "600" },
  disabled: { opacity: 0.4 },
});
