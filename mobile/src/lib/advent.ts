import data from "./advent-2026.json";
import type { Language, Profile } from "./content";

// "Advent together": one reading, reflection, question and prayer for each
// day from 1 to 25 December (mobile/src/lib/advent-2026.json, reviewed in
// docs/content/advent-2026-review.md). Nothing is shown until the founders
// approve the text (approved: true), except in a preview build made with
// EXPO_PUBLIC_ADVENT_PREVIEW=true. Only languages already written are shown.

export type AdventWeek = keyof typeof data.weeks;
export type AdventText = {
  title: string;
  reflection: string;
  question: string;
  prayer: string;
};
export type AdventDay = {
  date: string;
  week: AdventWeek;
  verses: string[];
  editionVerses?: Record<string, string[]>;
  catholic?: Partial<Record<Language, string>>;
  // Orthodox readers keep the Nativity Fast: on a few days (the Western
  // wreath candles, Christmas on 25 December) they get their own wording.
  orthodox?: Partial<Record<Language, Partial<AdventText>>>;
} & Partial<Record<Language, AdventText>>;

const days = data.days as AdventDay[];
export const adventDays = days;

export function adventApproved(preview = process.env.EXPO_PUBLIC_ADVENT_PREVIEW) {
  return data.approved === true || preview === "true";
}

/** The person's local calendar date, as YYYY-MM-DD. */
export function localDate(now: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Today's reading (1–25 December), when Advent is approved and written in this language. */
export function adventToday(
  language: Language,
  now = new Date(),
  approved = adventApproved(),
) {
  if (!approved || !data.languages.includes(language)) return null;
  const today = localDate(now);
  const index = days.findIndex((d) => d.date === today);
  return index < 0 ? null : { day: days[index], number: index + 1 };
}

/** A day that has already come (or today), never a later one. */
export function adventDayFor(
  date: string,
  language: Language,
  now = new Date(),
  approved = adventApproved(),
) {
  if (!approved || !data.languages.includes(language)) return null;
  const index = days.findIndex((d) => d.date === date);
  return index < 0 || date > localDate(now)
    ? null
    : { day: days[index], number: index + 1 };
}

export function weekName(week: AdventWeek, language: Language) {
  const names = data.weeks[week] as Partial<Record<Language, string>>;
  return names[language] ?? names.en ?? week;
}

export function adventText(day: AdventDay, language: Language, orthodox = false): AdventText {
  const text = (day[language] ?? day.en)!;
  const own = orthodox && day[language] ? day.orthodox?.[language] : undefined;
  return own ? { ...text, ...own } : text;
}

// Orthodox Christians keep the Nativity Fast rather than "Advent"; Catholic
// readers get the day's feast or antiphon. Explicit answers win; "still
// exploring" gets neither.
export function adventFraming(profile: Profile) {
  const choice = profile.faithChoice;
  if (choice === "exploring" || choice === "unspecified") return "general";
  const tradition = choice ?? profile.tradition;
  return tradition === "orthodox"
    ? "orthodox"
    : tradition === "catholic"
      ? "catholic"
      : "general";
}
export function orthodoxNote(language: Language) {
  const notes = data.orthodox as Partial<Record<Language, string>>;
  return notes[language] ?? notes.en!;
}

// The Bible each language reads Advent from when the person's own edition
// has no full reader in the app (Figueiredo, Torres Amat).
const fallback: Record<Language, string> = {
  en: "web",
  pt: "blivre",
  es: "rv1909",
  ru: "synodal",
};
const NEW_TESTAMENT = new Set([
  "MAT", "MRK", "LUK", "JHN", "ACT", "ROM", "1CO", "2CO", "GAL", "EPH", "PHP",
  "COL", "1TH", "2TH", "1TI", "2TI", "TIT", "PHM", "HEB", "JAS", "1PE", "2PE",
  "1JN", "2JN", "3JN", "JUD", "REV",
]);
/**
 * The verse ids to read for a day in the person's edition, e.g.
 * ["brenton:ISA.9.1"]. Brenton is the Greek Old Testament only, so its
 * readers see the WEB for New Testament days.
 */
export function adventVerseIds(
  day: AdventDay,
  collection: string | null,
  language: Language,
) {
  let chosen = collection ?? fallback[language] ?? "web";
  if (chosen === "brenton" && day.verses.some((v) => NEW_TESTAMENT.has(v.split(".")[0])))
    chosen = "web";
  const refs = day.editionVerses?.[chosen] ?? day.verses;
  return refs.map((ref) => `${chosen}:${ref}`);
}
