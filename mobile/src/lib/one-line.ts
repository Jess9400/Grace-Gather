// A short capital-letter label ("BEFORE CHRISTMAS · DAY 8") should stay on one
// line on every phone and in every language, never leaving a lone word or
// number underneath and never cut off with "…". Given the room it has, this
// returns the largest type size, up to its normal size, at which the label
// fits, with its letter spacing scaled to match. It works the same on iPhone
// and on the web, where the system's own shrink-to-fit is missing.
//
// Capitals in the system face are about two-thirds of the type size wide.
const CAPITAL_WIDTH = 0.68;

export function fitOneLine(text: string, room: number, size = 11, spacing = 1.2, smallest = 8.5) {
  const letters = [...text].length;
  if (!room || !letters) return { size, spacing, fits: true };
  // Width of one letter at type size s: s × (capital width + spacing ÷ size).
  const each = CAPITAL_WIDTH + spacing / size;
  const exact = Math.floor((room / letters / each) * 10) / 10;
  const chosen = Math.max(smallest, Math.min(size, exact));
  return { size: chosen, spacing: (spacing * chosen) / size, fits: exact >= smallest };
}
