export type NoteStyle = "bold" | "underline" | "highlight";
/** Offsets use UTF-16, matching React Native TextInput's selection. No HTML is stored. */
export type NoteMark = { start: number; end: number; style: NoteStyle };
const styles: NoteStyle[] = ["bold", "underline", "highlight"];
export function cleanMarks(body: string, marks: unknown): NoteMark[] {
  if (!Array.isArray(marks)) return [];
  return marks
    .slice(0, 300)
    .filter(
      (m): m is NoteMark =>
        !!m &&
        styles.includes(m.style) &&
        Number.isInteger(m.start) &&
        Number.isInteger(m.end) &&
        m.start >= 0 &&
        m.end > m.start &&
        m.end <= body.length,
    )
    .map(({ start, end, style }) => ({ start, end, style }));
}
export function hasNoteStyle(
  body: string,
  marks: NoteMark[],
  start: number,
  end: number,
  style: NoteStyle,
) {
  if (start >= end || start < 0 || end > body.length) return false;
  let through = start;
  for (const mark of cleanMarks(body, marks)
    .filter((m) => m.style === style)
    .sort((a, b) => a.start - b.start))
    if (mark.start <= through && mark.end > through) through = mark.end;
  return through >= end;
}
export function toggleMark(
  body: string,
  marks: NoteMark[],
  start: number,
  end: number,
  style: NoteStyle,
) {
  if (start >= end || start < 0 || end > body.length) return marks;
  const current = cleanMarks(body, marks);
  // Toggle a fully styled selection off, including a selection within an existing range.
  if (hasNoteStyle(body, current, start, end, style))
    return current.flatMap((m) =>
      m.style !== style || m.end <= start || m.start >= end
        ? [m]
        : [
            { ...m, end: start },
            { ...m, start: end },
          ].filter((x) => x.end > x.start),
    );
  return cleanMarks(body, [...current, { start, end, style }]);
}
/** Preserve formatting outside an edit; newly typed text is deliberately plain. */
export function editMarks(
  before: string,
  after: string,
  marks: NoteMark[],
): NoteMark[] {
  let start = 0,
    oldEnd = before.length,
    newEnd = after.length;
  while (start < oldEnd && start < newEnd && before[start] === after[start])
    start++;
  while (
    oldEnd > start &&
    newEnd > start &&
    before[oldEnd - 1] === after[newEnd - 1]
  ) {
    oldEnd--;
    newEnd--;
  }
  const delta = newEnd - oldEnd;
  return cleanMarks(
    after,
    marks.flatMap((m) => [
      ...(m.start < start ? [{ ...m, end: Math.min(m.end, start) }] : []),
      ...(m.end > oldEnd
        ? [
            {
              ...m,
              start: Math.max(m.start, oldEnd) + delta,
              end: m.end + delta,
            },
          ]
        : []),
    ]),
  );
}
export function trimNote(body: string, marks: NoteMark[]) {
  const start = body.length - body.trimStart().length,
    text = body.trim();
  return {
    body: text,
    formatting: cleanMarks(
      text,
      marks.map((m) => ({
        ...m,
        start: Math.max(0, m.start - start),
        end: Math.min(text.length, m.end - start),
      })),
    ),
  };
}
export function noteSegments(body: string, marks: unknown) {
  const valid = cleanMarks(body, marks),
    cuts = [
      ...new Set([0, body.length, ...valid.flatMap((m) => [m.start, m.end])]),
    ].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => ({
    text: body.slice(start, cuts[i + 1]),
    styles: valid
      .filter((m) => m.start <= start && m.end >= cuts[i + 1])
      .map((m) => m.style),
  }));
}
