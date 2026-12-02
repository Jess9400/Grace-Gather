import {
  chapterRows,
  collections,
  readingLocation,
  type ReadingVerse,
} from "./bible";
/** A chapter has its own note key; it never overwrites the first verse's note. */
export function chapterStudy(verse: ReadingVerse | null) {
  if (!verse) return null;
  const location = readingLocation(verse.id);
  if (!location) return null;
  const index = collections[location.collection].index.books.findIndex(
    (b) => b.code === location.code,
  );
  const rows = chapterRows(index, location.chapter, location.collection);
  if (!rows.length) return null;
  return {
    id: `chapter:${location.collection}:${location.code}.${location.chapter}`,
    reference: `${collections[location.collection].index.books[index].name} ${location.chapter}`,
    rows,
  };
}
export function chapterNoteVerse(id: string) {
  const m = /^chapter:([a-z0-9]+):([A-Z0-9]{3})\.(\d+)$/.exec(id);
  return m ? `${m[1]}:${m[2]}.${m[3]}.1` : null;
}
