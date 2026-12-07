// "Mon, Dec 7, 7:00 – 8:00 PM GMT": a start and end time, written once.
// Intl.DateTimeFormat.formatRange does this on the web, but the iPhone app's
// JavaScript engine (Hermes) does not have it, and calling it there crashes
// the screen. This uses it when present and otherwise writes the range itself.
export function formatTimeRange(
  locale: string,
  start: Date,
  end: Date,
  options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
) {
  const format = new Intl.DateTimeFormat(locale, options) as Intl.DateTimeFormat & {
    formatRange?: (a: Date, b: Date) => string;
  };
  if (typeof format.formatRange === "function") {
    try {
      return format.formatRange(start, end);
    } catch {
      // Fall through to the written-out range.
    }
  }
  const sameDay = start.toDateString() === end.toDateString();
  if (!sameDay) return `${format.format(start)} – ${format.format(end)}`;
  // Same day: the date once, then the two times ("…, 7:00 PM – 8:00 PM GMT").
  const { hour, minute, hour12, timeZoneName, ...day } = options;
  const time = new Intl.DateTimeFormat(locale, { hour, minute, hour12, timeZoneName });
  const date = Object.keys(day).length ? new Intl.DateTimeFormat(locale, day).format(start) : "";
  const startTime = new Intl.DateTimeFormat(locale, { hour, minute, hour12 }).format(start);
  const range = `${startTime} – ${time.format(end)}`;
  return date ? `${date}, ${range}` : range;
}
