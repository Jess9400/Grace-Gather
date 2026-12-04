import type { Gathering } from "./gatherings";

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

/** Feature current sessions first, followed by the next occurrence of each series. */
export function featuredGatherings(
  items: Gathering[],
  now: number,
): Gathering[] {
  const available = items
    .filter(
      (gathering) =>
        gathering.status === "published" && Date.parse(gathering.ends_at) > now,
    )
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
  const live = available.filter(
    (gathering) => Date.parse(gathering.starts_at) <= now,
  );
  const liveSeries = new Set(
    live.map((gathering) => gathering.series_id).filter(Boolean),
  );
  const upcoming = available.filter(
    (gathering) =>
      Date.parse(gathering.starts_at) > now &&
      !liveSeries.has(gathering.series_id),
  );
  return [...live, ...nextSessionPerSeries(upcoming)];
}
