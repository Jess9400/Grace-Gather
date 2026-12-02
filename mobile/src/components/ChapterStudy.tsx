import { useEffect, useState } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { StudyHeader, StudyAction } from "./StudyControls";
import { Body, External, colors, serif } from "./quiet-ui";
import StudyGeography from "./StudyGeography";
import { chapterStudy } from "../lib/chapter-study";
import {
  fetchChapterStudyNotes,
  type OpenStudyNotes,
} from "../lib/open-study-notes";
import type { ReadingVerse } from "../lib/bible";
import type { Language } from "../lib/content";
import copy from "../lib/notebook-copy.json";
import workspace from "../lib/study-workspace-copy.json";
import pro from "../lib/pro-study-preview.json";
export default function ChapterStudy({
  verse,
  language,
  mode,
  onVerse,
  onClose,
}: {
  verse: ReadingVerse;
  language: Language;
  mode: "reading" | "deeper" | "sources" | "theology";
  onVerse: (verse: ReadingVerse) => void;
  onClose: () => void;
}) {
  const chapter = chapterStudy(verse),
    c = copy[language];
  const [loaded, setLoaded] = useState<{
    key: string;
    notes: OpenStudyNotes | null;
    error: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0),
    [sources, setSources] = useState(mode === "sources");
  const key = `${verse.id}:${language}:${attempt}`;
  const loading = loaded?.key !== key;
  const notes = loading ? null : loaded.notes;
  const error = !loading && loaded.error;
  const lastVerse = Number(chapter?.rows.at(-1)?.id.split(".").at(-1)) || 999;
  useEffect(() => {
    let live = true;
    fetchChapterStudyNotes(verse.id, language, lastVerse)
      .then((notes) => {
        if (live) setLoaded({ key, notes, error: false });
      })
      .catch(() => {
        if (live) setLoaded({ key, notes: null, error: true });
      });
    return () => {
      live = false;
    };
  }, [verse.id, language, lastVerse, key]);
  if (!chapter) return null;
  const note = notes?.detail ?? notes?.overview;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardLift>
        <View style={s.shade}>
          <View style={s.sheet}>
            <StudyHeader
              title={chapter.reference}
              closeLabel={pro[language].close}
              onClose={onClose}
            />
            <SheetScroll
              contentContainerStyle={{ gap: 18, paddingVertical: 16 }}
            >
              <Body small>
                {verse.editionName} · {c.wholeChapter}
              </Body>
              {mode !== "reading" && (
                <>
                  {loading && <ActivityIndicator color={colors.goldInk} />}
                  {error && (
                    <StudyAction
                      secondary
                      title={workspace[language].tryAgain}
                      onPress={() => setAttempt((n) => n + 1)}
                    />
                  )}
                  {note && (
                    <View style={{ gap: 12 }}>
                      <Body>{note.title}</Body>
                      <Body>{note.text}</Body>
                    </View>
                  )}
                  {mode === "deeper" && (
                    <StudyGeography id={verse.id} language={language} />
                  )}
                  <Body small>
                    {mode === "theology" ? c.chapterTheology : c.chapterPrompt}
                  </Body>
                </>
              )}
              {chapter.rows.map((row) => (
                <Pressable
                  key={row.id}
                  accessibilityRole="button"
                  accessibilityLabel={row.reference}
                  onPress={() => onVerse(row)}
                  style={s.verse}
                >
                  <Text style={s.number}>{row.reference}</Text>
                  <Text selectable style={s.text}>
                    {row.text}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: sources }}
                onPress={() => setSources(!sources)}
              >
                <Body small>
                  {pro[language].sources} {sources ? "⌃" : "⌄"}
                </Body>
              </Pressable>
              {sources && (
                <View style={{ gap: 10 }}>
                  <Body small>{verse.attribution || verse.editionName}</Body>
                  <External url={verse.sourceUrl} title={verse.editionName} />
                  {!!verse.licenseUrl && (
                    <External
                      url={verse.licenseUrl}
                      title={pro[language].sources}
                    />
                  )}
                  {note && (
                    <>
                      <Body small>
                        {
                          {
                            en: "A study reference; Christian traditions may interpret the passage differently.",
                            pt: "Uma referência de estudo; diferentes tradições cristãs podem interpretar a passagem de outra forma.",
                            es: "Una referencia de estudio; las tradiciones cristianas pueden interpretar el pasaje de otra manera.",
                            ru: "Заметки отражают взгляды авторов; христианские традиции могут толковать их иначе.",
                          }[language]
                        }
                      </Body>
                      {note.reviewLevel !== "Professional" && (
                        <Body small>
                          {
                            {
                              en: "The source does not specify a professional review of this translation.",
                              pt: "A fonte não informa se esta tradução teve revisão profissional.",
                              es: "La fuente no indica si esta traducción tuvo una revisión profesional.",
                              ru: "Источник не указывает, была ли профессиональная проверка перевода.",
                            }[language]
                          }
                        </Body>
                      )}
                      <External
                        url={
                          note.source === "aquifer"
                            ? "https://github.com/BibleAquifer/AquiferOpenStudyNotes"
                            : "https://github.com/BibleAquifer/BiblicaStudyNotes"
                        }
                        title={`${note.source === "aquifer" ? "Aquifer Open Study Notes · Tyndale / Mission Mutual · CC BY-SA 4.0" : "Biblica Study Notes · Biblica / Mission Mutual · CC BY-SA 4.0"}`}
                      />
                      <External
                        url="https://creativecommons.org/licenses/by-sa/4.0/"
                        title="CC BY-SA 4.0"
                      />
                    </>
                  )}
                </View>
              )}
            </SheetScroll>
          </View>
        </View>
      </KeyboardLift>
    </Modal>
  );
}
const s = StyleSheet.create({
  shade: {
    flex: 1,
    padding: 18,
    justifyContent: "center",
    backgroundColor: "#0009",
  },
  sheet: {
    maxHeight: "90%",
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
    padding: 20,
  },
  verse: {
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  number: { fontSize: 13, color: colors.goldInk },
  text: { fontFamily: serif, fontSize: 21, lineHeight: 34, color: colors.ink },
});
