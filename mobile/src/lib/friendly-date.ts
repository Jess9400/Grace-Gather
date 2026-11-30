// Plain dates for lists people read: "Today", "Yesterday", otherwise a short
// local date such as "Sat, 28 Nov". `value` is an ISO timestamp or a local
// calendar date ("2026-11-28"); `now` is injectable for tests.
export function friendlyDate(
  value: string,
  language: string,
  words: { today: string; yesterday: string },
  now: Date = new Date(),
): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T12:00:00`)
    : new Date(value);
  if (Number.isNaN(day.getTime())) return value;
  const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key(day) === key(now)) return words.today;
  if (key(day) === key(yesterday)) return words.yesterday;
  return new Intl.DateTimeFormat(language, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(day.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(day);
}

// A month chip such as "November 2026" for a "2026-11" key.
export function monthName(key: string, language: string): string {
  const [year, month] = key.split("-").map(Number);
  if (!year || !month) return key;
  return new Intl.DateTimeFormat(language, {
    month: "long",
    year: "numeric",
  }).format(new Date(year, month - 1, 15));
}
