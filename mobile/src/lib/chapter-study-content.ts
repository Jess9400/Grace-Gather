import { studyFor, type ReadingVerse } from "./bible";
import { journalVerseStudy } from "./journal-verse-studies";
import { translatedStudy } from "./bible-study-translations";
import { themeReferenceFor } from "./journal-verse-reference";
import type { Language } from "./content";

/** The same sourced verse material, collected across the chapter and labelled by passage. */
export function chapterStudyContent(
  verses: ReadingVerse[],
  language: Language,
) {
  return verses.flatMap((verse) => {
    const journal =
      journalVerseStudy(themeReferenceFor(verse.id), language) ??
      translatedStudy(verse.id, language);
    const note = journal?.sources?.length
      ? journal
      : language === "en"
        ? studyFor(verse.id)
        : undefined;
    if (!note?.sources?.length) return [];
    return [
      {
        reference: verse.reference,
        context: note.context,
        meaning: note.meaning,
        theology: note.theology,
        teaching: note.teaching ?? [],
        differences: note.differences ?? [],
        sources: note.sources,
      },
    ];
  });
}
