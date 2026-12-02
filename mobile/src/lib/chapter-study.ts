/** Legacy chapter note links stay readable after returning study to verses. */
export function chapterNoteVerse(id: string) {
  const m = /^chapter:([a-z0-9]+):([A-Z0-9]{3})\.(\d+)$/.exec(id);
  return m ? `${m[1]}:${m[2]}.${m[3]}.1` : null;
}
