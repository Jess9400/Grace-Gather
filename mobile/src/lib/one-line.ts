// A short label ("BEFORE CHRISTMAS · DAY 8") should stay on one line on every
// phone and in every language, never leaving a lone word or number underneath
// and never cut off with "…". Given the room it has, this returns the largest
// type size, up to its normal size, at which the label fits, with its letter
// spacing scaled to match. It works the same on iPhone and on the web, where
// the system's own shrink-to-fit is missing.
//
// `letter` is how wide one letter is, as a share of the type size: about
// two-thirds for capitals in the system face, a little over half for ordinary
// mixed-case words. Cyrillic letters run about a tenth wider than Latin ones.
export const CAPITALS = 0.68;
export const WORDS = 0.56;

export function fitOneLine(text: string, room: number, size = 11, spacing = 1.2, smallest = 8.5, letter = CAPITALS) {
  const letters = [...text].length;
  if (!room || !letters) return { size, spacing, fits: true };
  const wide = /[Ѐ-ӿ]/.test(text) ? 1.1 : 1;
  // Width of one letter at type size s: s × (letter width + spacing ÷ size).
  const each = letter * wide + spacing / size;
  const exact = Math.floor((room / letters / each) * 10) / 10;
  const chosen = Math.max(smallest, Math.min(size, exact));
  return { size: chosen, spacing: (spacing * chosen) / size, fits: exact >= smallest };
}
