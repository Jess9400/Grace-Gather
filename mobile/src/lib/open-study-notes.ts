import { Platform } from "react-native";
import type { Language } from "./content";
import { themeReferenceFor } from "./journal-verse-reference";
import synodalNewTestament from "./synodal-nt-chapters.json";

type NoteRow = [number, number, string, string, "aquifer" | "biblica", string];
export type OpenStudyNote = {
  title: string;
  text: string;
  source: "aquifer" | "biblica";
  reviewLevel: string;
};
export type OpenStudyNotes = {
  detail?: OpenStudyNote;
  overview?: OpenStudyNote;
};
const cache = new Map<string, Promise<NoteRow[]>>();
const NEW_TESTAMENT = new Set(
  "MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE 1JN 2JN 3JN JUD REV".split(
    " ",
  ),
);

/** Do not infer different editions' verse numbering. Only use explicit mappings. */
export function sourceReference(
  id: string,
): { book: string; chapter: number; verse: number } | null {
  const mapped = themeReferenceFor(id);
  const [edition, raw] = id.includes(":") ? id.split(":") : ["web", id];
  // Hebrew-numbered editions align with the notes. Other editions require an
  // explicit, verified cross-edition theme mapping (especially their Psalms).
  // The Synodal New Testament was compared with the World English Bible
  // chapter by chapter: in these chapters every verse has the same number
  // (the English only leaves out Luke 17:36, Acts 8:37, 15:34 and 24:7).
  // Acts 19 and 2 Corinthians 11 and 13 divide verses differently and are
  // not included. The Synodal Old Testament is not matched.
  const nt = /^([1-3]?[A-Z]{2,3})\.(\d+)\.\d+$/.exec(raw);
  // The Orthodox English Bible's New Testament is the World English Bible,
  // word for word and verse for verse (checked for all 260 chapters).
  // Its Septuagint Old Testament is not matched.
  const brentonNewTestament =
    edition === "brenton" && !!nt && NEW_TESTAMENT.has(nt[1]);
  const synodalAligned =
    edition === "synodal" &&
    !!nt &&
    (synodalNewTestament as Record<string, number[]>)[nt[1]]?.includes(
      Number(nt[2]),
    );
  const reference =
    mapped ??
    (synodalAligned || brentonNewTestament ? raw : undefined) ??
    (["web", "blivre", "rv1909"].includes(edition) ? raw : undefined);
  if (!reference) return null;
  const match = /^([1-3]?[A-Z]{2,3})\.(\d+)\.(\d+)$/.exec(reference);
  return match
    ? { book: match[1], chapter: Number(match[2]), verse: Number(match[3]) }
    : null;
}

/** Prefer the narrowest matching note; never attach a neighbouring verse's note. */
export function selectOpenStudyNotes(
  rows: NoteRow[],
  chapter: number,
  verse: number,
  language: Language = "en",
): OpenStudyNotes {
  const key = chapter * 1000 + verse;
  const select = (source: NoteRow[4]) => {
    const candidates = rows.filter(
      (row) =>
        row[4] === source &&
        (row[5] === "Professional" || language === "pt" || language === "es") &&
        row[0] <= key &&
        key <= row[1],
    );
    candidates.sort((a, b) => a[1] - a[0] - (b[1] - b[0]));
    const row = candidates[0];
    return row
      ? { title: row[2], text: row[3], source, reviewLevel: row[5] }
      : undefined;
  };
  return { detail: select("aquifer"), overview: select("biblica") };
}

export async function fetchOpenStudyNotes(
  id: string,
  language: Language,
  wholeChapterLastVerse?: number,
): Promise<OpenStudyNotes | null> {
  const ref = sourceReference(id);
  if (!ref) return null;
  const rows = await loadBookNotes(ref.book, language);
  return wholeChapterLastVerse
    ? selectChapterStudyNotes(
        rows,
        ref.chapter,
        wholeChapterLastVerse,
        language,
      )
    : selectOpenStudyNotes(rows, ref.chapter, ref.verse, language);
}

async function loadBookNotes(
  book: string,
  language: Language,
): Promise<NoteRow[]> {
  const key = `${language}/${book}`;
  const base =
    Platform.OS === "web" ? "" : "https://grace-gather.findflockie.workers.dev";
  let request = cache.get(key);
  if (!request) {
    request = fetch(`${base}/study-notes/v1/${key}.json`).then(
      async (response) => {
        if (
          !response.ok ||
          !response.headers.get("content-type")?.includes("json")
        )
          throw Error("study_notes_unavailable");
        const rows: unknown = await response.json();
        if (!Array.isArray(rows)) throw Error("study_notes_invalid");
        return rows as NoteRow[];
      },
    );
    cache.set(key, request);
    // Keep a handful of recently used books, not the entire library in memory.
    if (cache.size > 4) cache.delete(cache.keys().next().value!);
    const pending = request;
    request.catch(() => {
      if (cache.get(key) === pending) cache.delete(key);
    });
  }
  return request;
}

export type ChapterStudyReference = OpenStudyNote & {
  start: number;
  end: number;
  wholeChapter: boolean;
};

/** Retain source ranges throughout the chapter; never call verse 1 a chapter overview. */
export function selectChapterStudyReferences(
  rows: NoteRow[],
  chapter: number,
  lastVerse: number,
  language: Language,
): ChapterStudyReference[] {
  const first = chapter * 1000 + 1,
    last = chapter * 1000 + lastVerse;
  const seen = new Set<string>();
  return rows
    .filter(
      (row) =>
        (row[5] === "Professional" || language === "pt" || language === "es") &&
        row[0] <= last &&
        row[1] >= first,
    )
    .sort((a, b) => {
      const wholeA = a[0] <= first && a[1] >= last;
      const wholeB = b[0] <= first && b[1] >= last;
      return (
        Number(wholeB) - Number(wholeA) ||
        (wholeA && wholeB ? a[1] - a[0] - (b[1] - b[0]) : 0) ||
        a[0] - b[0] ||
        a[1] - b[1]
      );
    })
    .flatMap((row) => {
      const key = `${row[4]}:${row[0]}:${row[1]}:${row[3]}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [
        {
          title: row[2],
          text: row[3],
          source: row[4],
          reviewLevel: row[5],
          start: row[0],
          end: row[1],
          wholeChapter: row[0] <= first && row[1] >= last,
        },
      ];
    });
}

/** The caller supplies a chapter whose complete edition alignment has been checked. */
export async function fetchChapterStudyReferences(
  ref: { book: string; chapter: number; lastVerse: number },
  language: Language,
) {
  return selectChapterStudyReferences(
    await loadBookNotes(ref.book, language),
    ref.chapter,
    ref.lastVerse,
    language,
  );
}

/** Only a note covering the full chapter (or the book) qualifies as chapter context. */
export function selectChapterStudyNotes(
  rows: NoteRow[],
  chapter: number,
  lastVerse: number,
  language: Language,
): OpenStudyNotes {
  const covering = rows.filter(
    (row) =>
      row[0] <= chapter * 1000 + 1 && row[1] >= chapter * 1000 + lastVerse,
  );
  return selectOpenStudyNotes(covering, chapter, 1, language);
}
export function fetchChapterStudyNotes(
  id: string,
  language: Language,
  lastVerse: number,
) {
  return fetchOpenStudyNotes(id, language, lastVerse);
}
