// After the Advent readings end: what Home's season line shows.
// - 1 January, for everyone: a blessing for the new year.
// - 6 January, for everyone else: the Magi (Epiphany, Día de Reyes). For
//   Orthodox readers that day is Christmas Eve, so the countdown stays.
// - Orthodox readers whose church keeps 7 January: from 26 December a
//   countdown to Christmas, and on 7 January the Christmas greeting.
// Dates are the person's own calendar day.
export type ChristmasMoment =
  | { kind: "newYear" }
  | { kind: "epiphany" }
  | { kind: "comingJan7"; days: number }
  | { kind: "christmasJan7" };

export function christmasMoment(orthodox: boolean, now: Date): ChristmasMoment | null {
  const month = now.getMonth();
  const day = now.getDate();
  if (month === 0 && day === 1) return { kind: "newYear" };
  if (!orthodox) return month === 0 && day === 6 ? { kind: "epiphany" } : null;
  if (month === 0 && day === 7) return { kind: "christmasJan7" };
  if ((month === 11 && day >= 26) || (month === 0 && day < 7)) {
    const today = new Date(now.getFullYear(), month, day);
    const christmas = new Date(month === 11 ? now.getFullYear() + 1 : now.getFullYear(), 0, 7);
    return { kind: "comingJan7", days: Math.round((christmas.getTime() - today.getTime()) / 86400000) };
  }
  return null;
}
