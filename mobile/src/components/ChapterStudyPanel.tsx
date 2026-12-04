import { chapterStudyContent } from "../lib/chapter-study-content";
import { Disclosure } from "./CommunityControls";
import { useEffect, useRef, useState } from "react";
import { Modal, View, Text, ActivityIndicator, StyleSheet } from "react-native";
import { Body, External, colors, serif } from "./quiet-ui";
import { StudyAction, StudyHeader } from "./StudyControls";
import { SheetScroll } from "./KeyboardSheet";
import StudyGeography from "./StudyGeography";
import { requireProAction } from "../lib/membership";
import { alignedChapter, type StudyChapter } from "../lib/chapter-study";
import {
  fetchChapterStudyReferences,
  type ChapterStudyReference,
} from "../lib/open-study-notes";
import type { Language } from "../lib/content";
import copy from "../lib/chapter-study-copy.json";
import toolsCopy from "../lib/pro-study-preview.json";
import { useApp } from "../lib/state";
import ChristianStudyReferences from "./ChristianStudyReferences";

/** Additive chapter reader. Single-verse StudyPage and its source selection stay intact. */
export default function ChapterStudyPanel({
  chapter,
  panel,
  language,
  onClose,
  onAsk,
}: {
  chapter: StudyChapter;
  panel: "deeper" | "theology" | "sources";
  language: Language;
  onClose: () => void;
  /** Closes this sheet and opens the question box for the chapter. */
  onAsk?: () => void;
}) {
  const { profile } = useApp();
  const [allowed, setAllowed] = useState(false);
  const cancelAccess = useRef<() => void>(() => {});
  const close = () => {
    cancelAccess.current();
    onClose();
  };
  const [rows, setRows] = useState<ChapterStudyReference[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(8);
  const c = copy[language],
    t = toolsCopy[language];
  const ref = alignedChapter(chapter.verses);
  const refKey = ref ? `${ref.book}.${ref.chapter}.${ref.lastVerse}` : "";
  useEffect(() => {
    let active = true;
    cancelAccess.current = () => {
      active = false;
    };
    void requireProAction(
      () => {
        if (active) setAllowed(true);
      },
      () => active,
    ).then((allowed) => {
      if (active && !allowed) onClose();
    });
    return () => {
      active = false;
    };
  }, [onClose]);
  useEffect(() => {
    if (!allowed || !refKey) return;
    let active = true;
    const [book, ch, lastVerse] = refKey.split(".");
    fetchChapterStudyReferences(
      { book, chapter: Number(ch), lastVerse: Number(lastVerse) },
      language,
    )
      .then((value) => {
        if (active) setRows(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [allowed, refKey, language, attempt]);
  const overviews = rows?.filter((row) => row.wholeChapter) ?? [];
  const passages = rows?.filter((row) => !row.wholeChapter) ?? [];
  const sourceRows = rows ?? [];
  const curated = chapterStudyContent(chapter.verses, language);
  // Nothing to read for this chapter: either this edition's chapters are not
  // matched to the study sources yet, or the sources have nothing for it.
  const empty =
    panel !== "sources" && !curated.length && (!ref || rows?.length === 0);
  return (
    <Modal
      visible={allowed}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <View style={s.shade}>
        <View style={s.sheet}>
          <StudyHeader
            title={
              panel === "deeper"
                ? t.toolContext
                : panel === "theology"
                  ? t.theologyTool
                  : c.sources
            }
            closeLabel={t.close}
            onClose={close}
          />
          <Body small>
            {c.wholeScope.replace("{reference}", chapter.reference)}
          </Body>
          <SheetScroll contentContainerStyle={s.content}>
            {!allowed ? (
              <ActivityIndicator color={colors.goldInk} />
            ) : (
              <>
                {panel === "deeper" && (
                  <StudyGeography
                    id={chapter.verses[0].id}
                    language={language}
                  />
                )}
                {ref && !rows && !error && (
                  <ActivityIndicator
                    accessibilityLabel={t.loading}
                    color={colors.goldInk}
                  />
                )}
                {error && (
                  <StudyAction
                    secondary
                    title={c.retry}
                    onPress={() => {
                      setError(false);
                      setAttempt((value) => value + 1);
                    }}
                  />
                )}
                {empty && (
                  <>
                    <Body>
                      {ref
                        ? c.noReferences
                        : c.emptyChapter.replace("{verse}", c.verse)}
                    </Body>
                    {onAsk && (
                      <StudyAction
                        wide
                        icon="sparkles-outline"
                        title={c.askChapter}
                        onPress={() => {
                          cancelAccess.current();
                          onAsk();
                        }}
                      />
                    )}
                  </>
                )}
                {panel !== "sources" && (
                  <ChristianStudyReferences
                    key={`${chapter.noteId}:${language}`}
                    tradition={profile.tradition}
                    language={language}
                    hasOwnStudy={curated.length > 0}
                    available={!!rows?.length}
                  >
                    {overviews.length > 0 && (
                      <View style={s.section}>
                        <Text style={s.heading}>{c.overview}</Text>
                        {overviews.map((row, index) => (
                          <Reference key={index} row={row} />
                        ))}
                      </View>
                    )}
                    {curated.map((note) => (
                      <View key={note.reference} style={s.reference}>
                        <Text style={s.heading}>{note.reference}</Text>
                        {panel === "deeper" ? (
                          <>
                            <Body>{note.context}</Body>
                            <Body>{note.meaning}</Body>
                          </>
                        ) : (
                          <>
                            {note.teaching.length ? (
                              note.teaching.map((point, index) => (
                                <View key={index} style={{ gap: 6 }}>
                                  <Text style={s.title}>{point.title}</Text>
                                  <Body>{point.text}</Body>
                                </View>
                              ))
                            ) : (
                              <Body>{note.theology}</Body>
                            )}
                            {note.differences.map((point, index) => (
                              <View key={index} style={{ gap: 6 }}>
                                <Text style={s.title}>{point.title}</Text>
                                <Body>{point.text}</Body>
                              </View>
                            ))}
                          </>
                        )}
                      </View>
                    ))}
                    {passages.length > 0 && (
                      <View style={s.section}>
                        <Text style={s.heading}>{c.passages}</Text>
                        {passages.slice(0, limit).map((row, index) => (
                          <Reference key={index} row={row} />
                        ))}
                        {passages.length > limit && (
                          <StudyAction
                            secondary
                            title={c.more}
                            onPress={() => setLimit((value) => value + 8)}
                          />
                        )}
                      </View>
                    )}
                  </ChristianStudyReferences>
                )}
                <Disclosure compact title={c.sources}>
                  {Array.from(
                    new Map(
                      curated
                        .flatMap((note) => note.sources)
                        .map((source) => [source.label, source]),
                    ).values(),
                  ).map((source) =>
                    source.url ? (
                      <External
                        key={source.label}
                        title={source.label}
                        url={source.url}
                      />
                    ) : (
                      <Body key={source.label} small>
                        {source.label}
                      </Body>
                    ),
                  )}
                  <Body small>
                    {chapter.verses[0].attribution ||
                      chapter.verses[0].editionName}
                  </Body>
                  {!!chapter.verses[0].licenseUrl && (
                    <External
                      title={chapter.verses[0].editionName}
                      url={chapter.verses[0].licenseUrl}
                    />
                  )}
                  {[...new Set(sourceRows.map((row) => row.source))].map(
                    (source) => (
                      <External
                        key={source}
                        title={
                          source === "aquifer"
                            ? "Aquifer Open Study Notes · Tyndale / Mission Mutual · CC BY-SA 4.0"
                            : "Biblica Study Notes · Biblica / Mission Mutual · CC BY-SA 4.0"
                        }
                        url={
                          source === "aquifer"
                            ? "https://github.com/BibleAquifer/AquiferOpenStudyNotes"
                            : "https://github.com/BibleAquifer/BiblicaStudyNotes"
                        }
                      />
                    ),
                  )}
                  {sourceRows.length > 0 && (
                    <>
                      <Body small>{c.traditions}</Body>
                      {sourceRows.some(
                        (row) => row.reviewLevel !== "Professional",
                      ) && <Body small>{c.review}</Body>}
                      <External
                        title="CC BY-SA 4.0"
                        url="https://creativecommons.org/licenses/by-sa/4.0/"
                      />
                    </>
                  )}
                </Disclosure>
              </>
            )}
          </SheetScroll>
        </View>
      </View>
    </Modal>
  );
}
function Reference({ row }: { row: ChapterStudyReference }) {
  return (
    <View style={s.reference}>
      <Text selectable style={s.title}>
        {row.title}
      </Text>
      <Body>{row.text}</Body>
    </View>
  );
}
const s = StyleSheet.create({
  shade: {
    flex: 1,
    padding: 18,
    backgroundColor: "#0009",
    justifyContent: "center",
  },
  sheet: {
    maxHeight: "90%",
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
    padding: 22,
    gap: 12,
    flexShrink: 1,
  },
  content: { gap: 22, paddingBottom: 24 },
  section: { gap: 20 },
  heading: { color: colors.goldInk, fontSize: 16, fontWeight: "600" },
  reference: {
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    paddingBottom: 20,
  },
  title: { color: colors.ink, fontFamily: serif, fontSize: 22, lineHeight: 30 },
});
