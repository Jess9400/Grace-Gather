import type { Gathering } from "./gatherings";

export function isPersonalSession(gathering: Gathering, now: number) {
  return !!(gathering.reserved || gathering.hosting) &&
    gathering.status === "published" &&
    Date.parse(gathering.ends_at) > now;
}

// Show minutes and seconds during the hour leading into a session.
export function gatheringCountdown(startsAt: string, now: number) {
  const seconds = Math.ceil((Date.parse(startsAt) - now) / 1000);
  if (!Number.isFinite(seconds) || seconds <= 0 || seconds > 3600) return null;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// Collapse occurrences only after applying date/search/tab filters. The
// selected date still opens that day's actual session, never an arbitrary one.
export function nextSessionPerSeries(items: Gathering[]): Gathering[] {
  const seen = new Set<string>();
  return [...items]
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .filter((g) => {
      const key = g.series_id || g.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
