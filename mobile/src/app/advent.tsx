import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Body, Button, Card, Heading, Screen, colors, serif } from "../components/quiet-ui";
import { useApp } from "../lib/state";
import {
  adventDayFor,
  adventDays,
  adventFraming,
  adventText,
  adventToday,
  adventVerseIds,
  localDate,
  orthodoxNote,
  weekName,
} from "../lib/advent";
import { adventCopy } from "../lib/advent-copy";
import ShareVerse from "../components/ShareVerse";
import {
  collectionFor,
  ensureCollection,
  getReadingVerse,
  type CollectionId,
  type ReadingVerse,
} from "../lib/bible";

// One day of "Advent together": the reading in the person's own Bible, a
// short reflection, one question they can take to the journal, and a prayer.
// Earlier days stay open; later days open on their date.
export default function Advent() {
  const { profile } = useApp();
  const lang = profile.language;
  const asked = useLocalSearchParams<{ date?: string }>();
  const today = adventToday(lang);
  const current =
    (asked.date ? adventDayFor(asked.date, lang) : null) ?? today;
  const [verses, setVerses] = useState<ReadingVerse[]>([]);
  const collection = collectionFor(profile);
  const ids = current ? adventVerseIds(current.day, collection, lang) : [];
  const key = ids.join(",");
  useEffect(() => {
    let active = true;
    if (!key) return;
    const wanted = key.split(",");
    const source = wanted[0].split(":")[0] as CollectionId;
    void ensureCollection(source)
      .catch(() => {})
      .then(() => {
        if (!active) return;
        setVerses(
          wanted
            .map((id) => getReadingVerse(id))
            .filter((v): v is ReadingVerse => !!v?.text),
        );
      });
    return () => {
      active = false;
    };
  }, [key]);
  if (!current)
    return (
      <Screen back home>
        <Body>{adventCopy(lang, "unavailable")}</Body>
      </Screen>
    );
  const framing = adventFraming(profile);
  const text = adventText(current.day, lang, framing === "orthodox");
  const eyebrow = [
    framing === "orthodox" ? adventCopy(lang, "beforeChristmas") : adventCopy(lang, "advent"),
    adventCopy(lang, "dayOf").replace("{n}", String(current.number)),
    framing === "orthodox" ? null : weekName(current.day.week, lang),
  ]
    .filter(Boolean)
    .join(" · ")
    .toUpperCase();
  const reference = verses.length
    ? verses.length > 1
      ? `${verses[0].reference}–${verses.at(-1)!.reference.split(":").pop()}`
      : verses[0].reference
    : "";
  const until = localDate(new Date());
  // Every day that has opened so far. The row stays whichever day is being
  // read, so day 1 can lead back to day 2 or to today.
  const opened = adventDays.slice(0, 25).filter((day) => day.date <= until);
  return (
    <Screen back home>
      <Text style={s.eyebrow}>{eyebrow}</Text>
      <Heading>{text.title}</Heading>
      {framing === "orthodox" && <Body small>{orthodoxNote(lang)}</Body>}
      {!!verses.length && (
        <Card>
          <Text style={s.scripture} selectable>
            {capitalised(verses.map((v) => v.text.trim().replace(/[’']$/, "")).join(" "))}
          </Text>
          <Text style={s.reference}>
            {reference} · {verses[0].editionName}
          </Text>
          <ShareVerse
            verse={{
              text: capitalised(verses.map((v) => v.text.trim().replace(/[’']$/, "")).join(" ")),
              reference,
              editionName: verses[0].editionName,
            }}
            language={lang}
          />
        </Card>
      )}
      <Body>{text.reflection}</Body>
      <View style={s.question}>
        <Text style={s.label}>{adventCopy(lang, "question")}</Text>
        <Text style={s.questionText}>{text.question}</Text>
      </View>
      <Button
        title={adventCopy(lang, "write")}
        onPress={() =>
          router.push({
            pathname: "/(tabs)/diary",
            params: { question: text.question },
          })
        }
      />
      <View style={s.prayer}>
        <Text style={s.label}>{adventCopy(lang, "prayer")}</Text>
        <Text style={s.prayerText}>{text.prayer}</Text>
      </View>
      {framing === "catholic" && !!current.day.catholic?.[lang] && (
        <Body small>{current.day.catholic[lang]}</Body>
      )}
      {opened.length > 1 && (
        <View style={{ gap: 10 }}>
          <Text style={s.label}>{adventCopy(lang, "earlier")}</Text>
          <View style={s.days}>
            {opened.map((day, i) => (
                  <Pressable
                    key={day.date}
                    accessibilityRole="button"
                    accessibilityLabel={`${adventCopy(lang, "dayOf").replace("{n}", String(i + 1))}: ${adventText(day, lang).title}`}
                    accessibilityState={{ selected: day.date === current.day.date }}
                    onPress={() => router.setParams({ date: day.date })}
                    style={[s.day, day.date === current.day.date && s.dayChosen]}
                  >
                    <Text style={[s.dayText, day.date === current.day.date && s.dayChosenText]}>
                      {i + 1}
                    </Text>
                  </Pressable>
            ))}
          </View>
        </View>
      )}
    </Screen>
  );
}
// Some readings begin mid-sentence ("but those who wait…").
function capitalised(text: string) {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}
const s = StyleSheet.create({
  eyebrow: { color: colors.goldInk, fontSize: 12, letterSpacing: 1.6, fontWeight: "600" },
  scripture: { color: colors.ink, fontFamily: serif, fontSize: 20, lineHeight: 30 },
  reference: { color: colors.goldInk, fontSize: 13, marginTop: 10 },
  label: { color: colors.goldInk, fontSize: 12, letterSpacing: 1.2, fontWeight: "600", textTransform: "uppercase" },
  question: { gap: 6, paddingVertical: 4 },
  questionText: { color: colors.ink, fontFamily: serif, fontSize: 21, lineHeight: 29 },
  prayer: { gap: 6, borderLeftWidth: 2, borderLeftColor: colors.gold, paddingLeft: 14 },
  prayerText: { color: colors.ink, fontSize: 17, lineHeight: 25, fontStyle: "italic" },
  days: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  day: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  dayChosen: { backgroundColor: colors.green, borderColor: colors.green },
  dayText: { color: colors.ink, fontSize: 15 },
  dayChosenText: { color: colors.paper, fontWeight: "600" },
});
