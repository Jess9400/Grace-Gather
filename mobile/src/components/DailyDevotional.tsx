import DevotionalStage from "./DevotionalStage";
import DevotionalSteps from "./DevotionalSteps";
import { requireProAction } from "../lib/membership";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  View,
  Text,
  Modal,
  ScrollView,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Button, Card, Body, Heading, colors, serif } from "./quiet-ui";
import { StudyAction, StudyHeader, StudyLink } from "./StudyControls";
import {
  devotionalCatalog,
  latestDevotionalForDate,
  devotionalArchive,
  localDevotionalDate,
  type DailyDevotional as Devotional,
} from "../lib/devotional-calendar";
import {
  devotionalHistory,
  recordDevotional,
  type DevotionalRead,
} from "../lib/devotional-history";
import {
  collections,
  ensureCollection,
  chapterRows,
  type ReadingVerse,
  type CollectionId,
} from "../lib/bible";
import type { Language } from "../lib/content";
import VerseNotes from "./VerseNotes";
import { useLocalDay } from "../lib/use-local-day";
import labels from "../lib/original-study-copy.json";
import studyCopy from "../lib/pro-study-preview.json";
import { useReducedMotion } from "../lib/use-reduced-motion";
import workspace from "../lib/study-workspace-copy.json";
import { friendlyDate, monthName } from "../lib/friendly-date";
import { Ionicons } from "@expo/vector-icons";

export default function DailyDevotional({
  language,
  collection,
  onFinished,
  onReadCount,
}: {
  language: Language;
  collection: CollectionId | null;
  onFinished: () => void;
  onReadCount: Dispatch<SetStateAction<number>>;
}) {
  const c = labels[language],
    study = studyCopy[language],
    w = workspace[language];
  const date = localDevotionalDate(useLocalDay());
  const [history, setHistory] = useState<DevotionalRead[]>([]);
  const [historyError, setHistoryError] = useState(false);
  const [selected, setSelected] = useState<Devotional | null>(null);
  const [archive, setArchive] = useState(false);
  const [month, setMonth] = useState("");
  const [limit, setLimit] = useState(20);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);
  // Today's devotional ends on a calm "done for today" page before closing.
  const [done, setDone] = useState(false);
  const [verse, setVerse] = useState<ReadingVerse | null>(null);
  const [verseError, setVerseError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reduced = useReducedMotion();
  const today = latestDevotionalForDate(date);
  const item = selected ?? today;
  useEffect(() => {
    let live = true;
    devotionalHistory()
      .then((rows) => {
        if (live) {
          setHistory(rows);
          onReadCount(rows.filter((row) => row.completedAt).length);
          setHistoryError(false);
        }
      })
      .catch(() => {
        if (live) setHistoryError(true);
      });
    return () => {
      live = false;
    };
  }, [attempt, onReadCount]);
  useEffect(() => {
    let live = true;
    if (!item) return;
    const [book, ch, v] = item.reference.split(".");
    // Daily readings use NT references shared by these editions. The actual
    // edition name stays visible. Never relabel a fallback as the chosen edition.
    const fallback: CollectionId = (
      { en: "web", pt: "blivre", es: "rv1909", ru: "synodal" } as const
    )[language];
    async function load() {
      for (const edition of [
        ...new Set(
          [collection, fallback].filter((id): id is CollectionId => !!id),
        ),
      ]) {
        await ensureCollection(edition);
        const b = collections[edition].index.books.findIndex(
          (row) => row.code === book,
        );
        const result = chapterRows(b, Number(ch), edition).find(
          (row) => Number(row.id.split(".").pop()) === Number(v),
        );
        if (result) {
          if (live) setVerse(result);
          return;
        }
      }
      throw Error("missing");
    }
    void load().catch(() => {
      if (live) setVerseError(true);
    });
    return () => {
      live = false;
    };
  }, [item, collection, language, attempt]);
  const record = async (entry: Devotional, bits = 0) => {
    const row = await recordDevotional(entry.id, bits);
    if (
      row.completedAt &&
      !history.some((old) => old.id === entry.id && old.completedAt)
    )
      onReadCount((count) => count + 1);
    setHistory((old) => [...old.filter((r) => r.id !== entry.id), row]);
    return row;
  };
  const open = (entry: Devotional, startStep = 0) => {
    void requireProAction(() => openUnlocked(entry, startStep));
  };
  const openUnlocked = (entry: Devotional, startStep = 0) => {
    if (entry.id !== item?.id) {
      setVerse(null);
      setVerseError(false);
    }
    setSelected(entry);
    setStep(startStep);
    setDone(false);
    setSaveError(false);
    void record(entry).catch(() => setHistoryError(true));
  };
  const move = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      await record(selected, 1 << step);
      setStep(step + 1);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  const finish = async () => {
    if (!selected || saving) return;
    setSaving(true);
    setSaveError(false);
    try {
      await record(selected, 15);
      onFinished();
      if (selected.id === today?.id) setDone(true);
      else setSelected(null);
    } catch {
      setSaveError(true);
    } finally {
      setSaving(false);
    }
  };
  const months = [
    ...new Set(
      devotionalCatalog
        .filter((d) => d.date <= date || !d.approved)
        .map((d) => d.date.slice(0, 7)),
    ),
  ];
  const rows = devotionalArchive(
    date,
    month,
    devotionalCatalog.some((entry) => !entry.approved),
  );
  const read = (entry: Devotional) =>
    history.find((row) => row.id === entry.id);
  const readRows = rows.filter((entry) => read(entry)?.completedAt).length;
  // Read, Reflect, Pray and Act, ticked as each step is finished.
  const cardSteps = [study.readStep, study.reflect, study.pray, study.actShort];
  const stepDone = (index: number) =>
    !!today &&
    (!!read(today)?.completedAt ||
      !!((read(today)?.steps ?? 0) & (1 << index)));
  const firstOpenStep = Math.max(
    0,
    [0, 1, 2, 3].findIndex((index) => !stepDone(index)),
  );
  const showSources = useState(false);
  const footnote = showSources[0];
  const setFootnote = showSources[1];
  return (
    <View style={s.stack}>
      <Card>
        <Text style={s.eyebrow}>
          {study.daily}
          {today
            ? ` · ${new Intl.DateTimeFormat(language, { month: "short", day: "numeric" }).format(new Date(today.date + "T12:00:00"))}`
            : ""}
        </Text>
        {today ? (
          <>
            <Heading>{today[language][0]}</Heading>
            {!selected && verse && (
              <View
                style={{
                  borderLeftWidth: 2,
                  borderLeftColor: colors.gold,
                  paddingLeft: 14,
                  gap: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: serif,
                    color: colors.ink,
                    fontSize: 22,
                    lineHeight: 33,
                  }}
                >
                  {verse.text}
                </Text>
                <Body small>
                  {verse.reference} · {verse.editionName}
                </Body>
              </View>
            )}
            <Body>{today[language][1]}</Body>
            <DevotionalSteps
              labels={cardSteps}
              current={firstOpenStep}
              completed={[0, 1, 2, 3].filter(stepDone)}
              onChoose={(index) => open(today, index)}
            />
            {!today.approved && <Body small>{c.draft}</Body>}
            <Button
              compact
              icon="book-outline"
              title={
                read(today)?.completedAt
                  ? study.doneToday
                  : firstOpenStep > 0
                    ? study.continueStep
                    : study.begin
              }
              onPress={() =>
                open(today, read(today)?.completedAt ? 0 : firstOpenStep)
              }
            />
          </>
        ) : (
          <Body>{c.queueEnd}</Body>
        )}
      </Card>
      <StudyLink
        title={c.history}
        icon="time-outline"
        onPress={() => setArchive(true)}
      />
      {historyError && <Body small>{study.historyError}</Body>}
      {historyError && (
        <StudyAction
          secondary
          title={c.retry}
          onPress={() => {
            setVerseError(false);
            setAttempt(attempt + 1);
          }}
        />
      )}
      <Modal
        visible={archive}
        transparent
        animationType={reduced ? "none" : "slide"}
        onRequestClose={() => setArchive(false)}
      >
        <KeyboardLift>
          <View style={s.shade}>
            <View style={s.sheet}>
              <StudyHeader
                title={c.history}
                closeLabel={c.close}
                onClose={() => setArchive(false)}
              />
              <SheetScroll style={{ flex: 1 }} contentContainerStyle={s.stack}>
                <View style={s.tally}>
                  <Text style={s.tallyText}>
                    {c.readOf
                      .replace("{read}", String(readRows))
                      .replace("{total}", String(rows.length))}
                  </Text>
                  <View style={s.tallyTrack}>
                    <View
                      style={[
                        s.tallyFill,
                        {
                          width: `${rows.length ? (100 * readRows) / rows.length : 0}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={s.monthScroll}
                >
                  <View style={s.months}>
                    {["", ...months].map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="button"
                        accessibilityState={{ selected: month === value }}
                        onPress={() => {
                          setMonth(value);
                          setLimit(20);
                        }}
                        style={[s.month, month === value && s.monthOn]}
                      >
                        <Text
                          style={[
                            s.monthText,
                            month === value && s.monthTextOn,
                          ]}
                        >
                          {value ? monthName(value, language) : c.all}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </ScrollView>
                {rows.slice(0, limit).map((entry) => {
                  const seen = read(entry);
                  const finished = !!seen?.completedAt;
                  const day = new Date(`${entry.date}T12:00:00`);
                  const when = friendlyDate(entry.date, language, w);
                  // The leaf already shows the day and month, so older days
                  // only add the weekday; "Today" and "Yesterday" stay words.
                  const label =
                    when === w.today || when === w.yesterday
                      ? when
                      : new Intl.DateTimeFormat(language, {
                          weekday: "long",
                        }).format(day);
                  return (
                    <Pressable
                      key={entry.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${when}. ${entry[language][0]}${finished ? `. ${c.seen}` : ""}`}
                      onPress={() => {
                        setArchive(false);
                        open(entry);
                      }}
                      style={({ pressed }) => [
                        s.entry,
                        entry.id === today?.id && s.entryToday,
                        pressed && s.entryPressed,
                      ]}
                    >
                      <View style={s.leaf}>
                        <Text style={s.leafMonth}>
                          {new Intl.DateTimeFormat(language, { month: "short" })
                            .format(day)
                            .replace(".", "")}
                        </Text>
                        <Text style={s.leafDay}>{day.getDate()}</Text>
                      </View>
                      <View style={s.entryBody}>
                        <Text style={s.entryWhen}>{label}</Text>
                        <Text style={s.title}>{entry[language][0]}</Text>
                        <View style={s.steps}>
                          {[0, 1, 2, 3].map((index) => (
                            <View
                              key={index}
                              style={[
                                s.step,
                                (finished ||
                                  !!((seen?.steps ?? 0) & (1 << index))) &&
                                  s.stepOn,
                              ]}
                            />
                          ))}
                        </View>
                      </View>
                      {finished ? (
                        <View style={s.entryDone}>
                          <Ionicons
                            name="checkmark"
                            size={16}
                            color={colors.paper}
                          />
                        </View>
                      ) : (
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={colors.muted}
                        />
                      )}
                    </Pressable>
                  );
                })}
                {rows.length > limit && (
                  <StudyAction
                    secondary
                    title={c.more}
                    onPress={() => setLimit(limit + 20)}
                  />
                )}
              </SheetScroll>
            </View>
          </View>
        </KeyboardLift>
      </Modal>
      <Modal
        visible={!!selected}
        transparent
        animationType={reduced ? "none" : "slide"}
        onRequestClose={() => setSelected(null)}
      >
        <KeyboardLift>
          <View style={s.shade}>
            <View style={s.sheet}>
              <StudyHeader
                title={selected?.[language][0] ?? study.daily}
                closeLabel={c.close}
                onClose={() => {
                  setSelected(null);
                  setDone(false);
                }}
              />
              <SheetScroll style={{ flex: 1 }} contentContainerStyle={s.stack}>
                {done ? (
                  <View style={s.done}>
                    <View style={s.doneMark}>
                      <Ionicons
                        name="checkmark"
                        size={30}
                        color={colors.paper}
                      />
                    </View>
                    <Text style={s.doneTitle}>{study.devotionalDone}</Text>
                    <Body>{study.devotionalTomorrow}</Body>
                  </View>
                ) : (
                  <>
                    <Text style={s.eyebrow}>
                      {selected ? friendlyDate(selected.date, language, w) : ""}
                    </Text>
                    <DevotionalSteps
                      labels={cardSteps}
                      current={step}
                      completed={[0, 1, 2, 3].filter(
                        (index) =>
                          !!(
                            (selected ? (read(selected)?.steps ?? 0) : 0) &
                            (1 << index)
                          ),
                      )}
                    />
                    <DevotionalStage title={cardSteps[step]} step={step}>
                      {step === 0 &&
                        (!verse && !verseError ? (
                          <ActivityIndicator color={colors.goldInk} />
                        ) : verse ? (
                          <>
                            <Text style={s.scripture}>{verse.text}</Text>
                            <Body small>
                              {verse.reference} · {verse.editionName}
                            </Body>
                          </>
                        ) : (
                          <>
                            <Body>{c.error}</Body>
                            <StudyAction
                              title={c.retry}
                              onPress={() => {
                                setVerseError(false);
                                setAttempt(attempt + 1);
                              }}
                            />
                          </>
                        ))}
                      {step === 1 && (
                        <Text style={s.reflection}>
                          {selected?.[language][1]}
                        </Text>
                      )}
                      {step === 2 && (
                        <Text style={s.reflection}>
                          {selected?.[language][3] ??
                            {
                              en: "Speak to God in your own words, or spend a moment in silence.",
                              pt: "Converse com Deus com suas palavras ou fique um momento em silêncio.",
                              es: "Habla con Dios con tus palabras o pasa un momento en silencio.",
                              ru: "Обратитесь к Богу своими словами или побудьте немного в тишине.",
                            }[language]}
                        </Text>
                      )}
                      {step === 3 && (
                        <Text style={s.reflection}>
                          {selected?.[language][2]}
                        </Text>
                      )}
                    </DevotionalStage>
                    {/* The note is its own page under the reading, not a
                        card inside the card, so there is room to write. */}
                    {step === 1 && selected && verse && (
                      <VerseNotes
                        verse={verse.id}
                        reference={verse.reference}
                        kind="devotional"
                        contextId={selected.id}
                        language={language}
                      />
                    )}
                    {selected && !selected.approved && (
                      <Body small>{c.draft}</Body>
                    )}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: footnote }}
                      onPress={() => setFootnote(!footnote)}
                    >
                      <Text style={s.eyebrow}>{study.sources} ⌄</Text>
                    </Pressable>
                    {footnote && (
                      <>
                        <Body small>{study.originalDevotional}</Body>
                        {verse && <Body small>{verse.attribution}</Body>}
                      </>
                    )}
                    {saveError && <Body>{c.saveError}</Body>}
                  </>
                )}
              </SheetScroll>
              {done ? (
                <View style={s.footer}>
                  <View style={{ flex: 1 }}>
                    <StudyAction
                      wide
                      title={study.backToToday}
                      onPress={() => {
                        setSelected(null);
                        setDone(false);
                      }}
                    />
                  </View>
                </View>
              ) : (
                <View style={s.footer}>
                  {step > 0 && (
                    <StudyAction
                      secondary
                      title={study.back}
                      onPress={() => setStep(step - 1)}
                    />
                  )}
                  <StudyAction
                    title={step === 3 ? c.complete : study.next}
                    loading={saving}
                    disabled={step === 0 && !verse}
                    onPress={() => void (step === 3 ? finish() : move())}
                  />
                </View>
              )}
            </View>
          </View>
        </KeyboardLift>
      </Modal>
    </View>
  );
}
const s = StyleSheet.create({
  stack: { gap: 20, paddingBottom: 24 },
  stageTitle: {
    fontFamily: serif,
    fontSize: 32,
    lineHeight: 40,
    color: colors.ink,
  },
  reflection: { color: colors.ink, fontSize: 19, lineHeight: 30 },
  shade: {
    flex: 1,
    backgroundColor: "#0009",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sheet: {
    backgroundColor: colors.paper,
    width: "100%",
    maxWidth: 720,
    height: "85%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    gap: 18,
  },
  eyebrow: { fontSize: 13, color: colors.muted, paddingVertical: 6 },
  tally: { gap: 8 },
  tallyText: { fontSize: 13, color: colors.muted },
  tallyTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  tallyFill: { height: 4, borderRadius: 2, backgroundColor: colors.gold },
  monthScroll: { flexGrow: 0, marginHorizontal: -22 },
  months: { flexDirection: "row", gap: 8, paddingHorizontal: 22 },
  month: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
    justifyContent: "center",
  },
  monthOn: { backgroundColor: colors.green, borderColor: colors.green },
  monthText: { fontSize: 14, color: colors.muted },
  monthTextOn: { color: colors.paper, fontWeight: "600" },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: colors.white,
  },
  entryToday: { borderColor: "#C9A45C73" },
  entryPressed: { opacity: 0.8 },
  leaf: {
    width: 52,
    paddingVertical: 8,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#C9A45C4D",
    alignItems: "center",
    gap: 1,
  },
  leafMonth: {
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.goldInk,
  },
  leafDay: {
    fontFamily: serif,
    fontSize: 22,
    lineHeight: 26,
    color: colors.ink,
  },
  entryBody: { flex: 1, minWidth: 0, gap: 4 },
  entryWhen: { fontSize: 12, color: colors.muted },
  steps: { flexDirection: "row", gap: 4, paddingTop: 4 },
  step: {
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#F4EBDA26",
  },
  stepOn: { backgroundColor: colors.gold },
  entryDone: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 19,
    lineHeight: 25,
    fontFamily: serif,
    color: colors.ink,
  },
  scripture: {
    fontSize: 27,
    fontFamily: serif,
    color: colors.ink,
    lineHeight: 39,
  },
  done: { alignItems: "center", gap: 12, paddingVertical: 36 },
  doneTitle: {
    fontFamily: serif,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
    textAlign: "center",
  },
  doneMark: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 14,
    gap: 10,
  },
});
