import {
  chapterRows,
  collections,
  readingLocation,
  type ReadingVerse,
} from "./bible";
import { sourceReference } from "./open-study-notes";

export type StudyChapter = {
  reference: string;
  noteId: string;
  verses: ReadingVerse[];
};

/** Chapter notes never overwrite a verse note, including older chapter notes. */
export function chapterNoteVerse(id: string) {
  const match = /^chapter:([a-z0-9]+):([A-Z0-9]{3})\.(\d+)$/.exec(id);
  return match ? `${match[1]}:${match[2]}.${match[3]}.1` : null;
}

/** Read the selected edition's actual chapter, not a synthetic verse. */
export function studyChapter(verse: ReadingVerse | null): StudyChapter | null {
  if (!verse) return null;
  const location = readingLocation(verse.id);
  if (!location) return null;
  const book = collections[location.collection].index.books.findIndex(
    (item) => item.code === location.code,
  );
  const verses = chapterRows(book, location.chapter, location.collection);
  if (!verses.length) return null;
  return {
    reference: verses[0].reference.replace(/:\d+$/, ""),
    noteId: `chapter:${location.collection}:${location.code}.${location.chapter}`,
    verses,
  };
}

/** A thematic mapping for one verse does not prove a whole chapter aligns. */
export function alignedChapter(verses: ReadingVerse[], original = false) {
  const refs = verses.map((verse) => {
    const mapped = sourceReference(verse.id);
    if (mapped || !original) return mapped;
    // Same verified NT fallback used by the existing original-language reader.
    const match = /^(dra|brenton):([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)$/.exec(
      verse.id,
    );
    const nt = [
      "MAT",
      "MRK",
      "LUK",
      "JHN",
      "ACT",
      "ROM",
      "1CO",
      "2CO",
      "GAL",
      "EPH",
      "PHP",
      "COL",
      "1TH",
      "2TH",
      "1TI",
      "2TI",
      "TIT",
      "PHM",
      "HEB",
      "JAS",
      "1PE",
      "2PE",
      "1JN",
      "2JN",
      "3JN",
      "JUD",
      "REV",
    ];
    return match && nt.includes(match[2])
      ? { book: match[2], chapter: Number(match[3]), verse: Number(match[4]) }
      : null;
  });
  const first = refs[0];
  if (
    !first ||
    first.verse !== 1 ||
    refs.some(
      (ref, index) =>
        !ref ||
        ref.book !== first.book ||
        ref.chapter !== first.chapter ||
        ref.verse !== Number(verses[index].id.split(".").pop()) ||
        (index > 0 && ref.verse <= refs[index - 1]!.verse),
    )
  )
    return null;
  return { ...first, lastVerse: refs[refs.length - 1]!.verse };
}

/** Include every verse in Ask AI; the existing request budget rejects oversize input. */
export function chapterStudyContext(chapter: StudyChapter) {
  return `Whole chapter (${chapter.reference}; ${chapter.verses[0].editionName}). Study the chapter as a whole: its structure, historical setting, developing themes and theological connections. Distinguish traditions and cite sources; do not present the opening verse as the whole chapter.\n${chapter.verses.map((verse) => `${verse.reference} ${verse.text}`).join("\n")}`;
}
