import { Disclosure } from "./CommunityControls";
import { useEffect, useState } from "react";
import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Body, External, colors, serif } from "./quiet-ui";
import { StudyAction, StudyLink } from "./StudyControls";
import StepBibleSearch from "./StepBibleSearch";
import OriginalScripture from "./OriginalScripture";
import { alignedChapter, type StudyChapter } from "../lib/chapter-study";
import {
  originalChapter,
  originalManifest,
  canPairOriginal,
  type OriginalChapter,
} from "../lib/original-scripture";
import type { ReadingVerse } from "../lib/bible";
import type { Language } from "../lib/content";
import copy from "../lib/chapter-study-copy.json";
import originalCopy from "../lib/original-study-copy.json";

/** Chapter overview, with the existing verse tools retained for grammar and concordance. */
export default function ChapterOriginalStudy({
  chapter,
  language,
  mode,
}: {
  chapter: StudyChapter;
  language: Language;
  mode: "words" | "parallel";
}) {
  const [text, setText] = useState<OriginalChapter | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [limit, setLimit] = useState(8);
  const [selected, setSelected] = useState<ReadingVerse | null>(null);
  const [query, setQuery] = useState("");
  const c = copy[language],
    o = originalCopy[language];
  const ref = alignedChapter(chapter.verses, true);
  const refKey = ref ? `${ref.book}.${ref.chapter}` : "";
  useEffect(() => {
    if (!refKey) return;
    let active = true;
    const [book, ch] = refKey.split(".");
    originalChapter(book, Number(ch))
      .then((value) => {
        if (active) setText(value);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [refKey, attempt]);
  const tokens = chapter.verses.flatMap(
    (verse) => text?.[verse.id.split(".").pop()!] ?? [],
  );
  const words = [
    ...new Map(
      tokens.flatMap((word) =>
        word[2].map((id) => [id, { id, word }] as const),
      ),
    ).values(),
  ];
  return (
    <View style={s.content}>
      <Body small>
        {c.wholeScope.replace("{reference}", chapter.reference)}
      </Body>
      {!ref && <Body small>{c.noOriginal}</Body>}
      {ref && !text && !error && <ActivityIndicator color={colors.goldInk} />}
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
      {mode === "words" || !ref ? (
        <>
          {words.length > 0 && (
            <View style={s.words}>
              {words.slice(0, limit * 5).map(({ id, word }) => (
                <Pressable
                  key={id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: query === id }}
                  onPress={() => setQuery(id)}
                  style={[s.word, query === id && s.chosen]}
                >
                  <Text style={s.original}>{word[0]}</Text>
                  <Text style={s.caption}>
                    {word[1]} · {id}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}
          {words.length > limit * 5 && (
            <StudyAction
              secondary
              title={c.more}
              onPress={() => setLimit((value) => value + 8)}
            />
          )}
          <StepBibleSearch
            key={query}
            initialQuery={query}
            verse={chapter.verses[0]}
            chapter={chapter}
            language={language}
          />
        </>
      ) : selected ? (
        <>
          <StudyLink
            icon="arrow-back"
            title={c.chapter}
            onPress={() => setSelected(null)}
          />
          <OriginalScripture
            key={selected.id}
            verse={selected}
            chapter={chapter}
            language={language}
          />
        </>
      ) : (
        <>
          {text &&
            chapter.verses.slice(0, limit).map((verse) => {
              const tokens = text[verse.id.split(".").pop()!] ?? [];
              return (
                <View key={verse.id} style={s.row}>
                  <Text style={s.reference}>{verse.reference}</Text>
                  <Text selectable style={s.original}>
                    {tokens.map((word) => word[0]).join(" ")}
                  </Text>
                  {canPairOriginal(tokens) ? (
                    <Text selectable style={s.translation}>
                      {verse.text}
                    </Text>
                  ) : (
                    <Body small>{o.numbering}</Body>
                  )}
                  {tokens.length > 0 && (
                    <StudyLink
                      icon="language-outline"
                      title={c.selectedWord}
                      onPress={() => setSelected(verse)}
                    />
                  )}
                </View>
              );
            })}
          {text && chapter.verses.length > limit && (
            <StudyAction
              secondary
              title={c.more}
              onPress={() => setLimit((value) => value + 8)}
            />
          )}
          <Disclosure compact title={c.sources}>
            <Body small>{o.notice}</Body>
            <Body small>{originalManifest.attribution}</Body>
            <Body small>{originalManifest.changes}</Body>
            <External
              title="STEPBible · CC BY 4.0"
              url={originalManifest.source}
            />
            <External
              title={chapter.verses[0].editionName}
              url={chapter.verses[0].licenseUrl}
            />
          </Disclosure>
        </>
      )}
    </View>
  );
}
const s = StyleSheet.create({
  content: { gap: 20 },
  words: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  word: {
    padding: 10,
    gap: 3,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
  },
  chosen: { borderColor: colors.gold },
  original: { fontSize: 22, lineHeight: 34, color: colors.ink },
  caption: { fontSize: 12, color: colors.muted },
  row: {
    gap: 12,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  reference: { color: colors.goldInk, fontSize: 14, fontWeight: "600" },
  translation: {
    color: colors.ink,
    fontFamily: serif,
    fontSize: 21,
    lineHeight: 32,
  },
});
