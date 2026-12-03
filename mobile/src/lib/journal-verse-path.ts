import type { Entry } from "./content";

// Curated thematic paths, not random Bible sampling. Every theme has at least
// five relevant passages. Earlier path positions are preserved; added passages
// broaden the choices. Only verses available in the reader's edition qualify.
// Being harmed has its own path: no pressure to forgive, reconcile or submit.
// References use Hebrew/WEB numbering, like the theme map.
export const versePaths: Record<string, string[]> = {
  hope: [
    "ROM.15.13",
    "LAM.3.23",
    "ISA.40.31",
    "ROM.8.39",
    "PSA.40.1",
    "HEB.4.16",
    "ROM.8.1",
  ],
  gratitude: [
    "1TH.5.18",
    "HEB.13.16",
    "JAS.5.13",
    "PSA.116.1",
    "COL.3.15",
    "GAL.6.10",
    "1PE.4.10",
    "ROM.15.13",
  ],
  joy: [
    "JAS.5.13",
    "1TH.5.18",
    "ROM.15.13",
    "COL.3.15",
    "ROM.12.15",
    "PSA.116.1",
    "HEB.13.16",
  ],
  peace: [
    "PHP.4.7",
    "JHN.14.27",
    "PSA.46.10",
    "COL.3.15",
    "ROM.12.18",
    "MAT.11.28",
    "PSA.23.2",
  ],
  "answered-prayer": [
    "PSA.116.1",
    "1TH.5.18",
    "JAS.5.13",
    "ROM.15.13",
    "COL.3.15",
    "HEB.13.16",
  ],
  grief: [
    "PSA.147.3",
    "JHN.11.35",
    "PSA.34.18",
    "PSA.23.4",
    "REV.21.4",
    "ROM.12.15",
    "GAL.6.2",
  ],
  "persistent-distress": [
    "PSA.34.18",
    "PSA.42.11",
    "1KI.19.7",
    "ISA.42.3",
    "PSA.40.1",
    "HEB.4.16",
    "GAL.6.2",
  ],
  lonely: [
    "DEU.31.8",
    "PSA.25.16",
    "JHN.14.18",
    "PSA.139.10",
    "ISA.41.10",
    "EPH.2.19",
    "GAL.6.2",
  ],
  anxiety: [
    "1PE.5.7",
    "PSA.94.19",
    "PSA.56.3",
    "JHN.14.27",
    "PHP.4.7",
    "HEB.4.16",
  ],
  illness: [
    "JAS.5.16",
    "PSA.6.2",
    "PSA.73.26",
    "2CO.12.9",
    "2CO.4.16",
    "GAL.6.2",
    "HEB.4.16",
  ],
  hopelessness: [
    "LAM.3.22",
    "PSA.13.1",
    "LAM.3.23",
    "ISA.43.2",
    "ROM.15.13",
    "HEB.4.16",
    "ROM.8.39",
  ],
  guilt: [
    "1JN.1.9",
    "PSA.51.10",
    "ISA.1.18",
    "LUK.15.20",
    "PSA.103.12",
    "ROM.8.1",
    "EPH.4.29",
  ],
  exhaustion: [
    "MRK.6.31",
    "MAT.11.28",
    "PSA.23.2",
    "ISA.40.29",
    "ISA.40.31",
    "GAL.6.2",
    "HEB.4.16",
  ],
  overwhelm: [
    "MAT.11.28",
    "PSA.61.2",
    "PSA.55.22",
    "PSA.46.10",
    "2CO.4.8",
    "GAL.6.2",
    "HEB.4.16",
  ],
  sadness: [
    "PSA.42.11",
    "PSA.56.8",
    "JHN.16.22",
    "PSA.126.5",
    "ZEP.3.17",
    "ROM.12.15",
    "GAL.6.2",
  ],
  doubt: [
    "PSA.13.1",
    "MRK.9.24",
    "1KI.19.12",
    "PSA.73.23",
    "ROM.8.39",
    "HEB.4.16",
  ],
  anniversary: [
    "MAT.5.4",
    "JHN.11.35",
    "ROM.12.15",
    "PSA.147.3",
    "REV.21.4",
    "PSA.23.4",
  ],
  venting: [
    "JAS.1.19",
    "PSA.62.8",
    "HEB.4.16",
    "GAL.6.2",
    "1PE.5.7",
    "PSA.34.18",
    "ROM.12.5",
  ],
  homesick: [
    "ROM.12.5",
    "EPH.2.19",
    "ROM.15.7",
    "DEU.31.8",
    "JHN.14.18",
    "ISA.41.10",
  ],
  anger: [
    "JAS.1.19",
    "EPH.4.26",
    "EPH.4.29",
    "ROM.12.18",
    "PHP.4.7",
    "MAT.6.34",
    "1PE.5.7",
    "PSA.46.10",
  ],
  decision: [
    "JAS.1.5",
    "HEB.4.16",
    "MAT.6.34",
    "PSA.46.10",
    "1PE.5.7",
    "PSA.62.8",
  ],
  service: [
    "HEB.13.16",
    "GAL.6.10",
    "1PE.4.10",
    "GAL.6.2",
    "1TH.5.11",
    "1TH.5.18",
    "ROM.15.7",
    "JAS.5.13",
  ],
  listen: [
    "1TH.5.11",
    "JAS.1.19",
    "ROM.12.15",
    "GAL.6.2",
    "EPH.4.29",
    "ROM.12.5",
    "HEB.13.16",
    "ROM.15.7",
  ],
  welcome: [
    "ROM.15.7",
    "EPH.2.19",
    "ROM.12.5",
    "1PE.4.10",
    "GAL.6.10",
    "JAS.1.19",
    "1TH.5.11",
    "HEB.13.16",
  ],
  habit: [
    "1CO.10.13",
    "ROM.8.1",
    "HEB.4.16",
    "1JN.1.9",
    "PSA.51.10",
    "JAS.1.5",
    "1PE.5.7",
  ],
  money: [
    "MAT.6.34",
    "1PE.5.7",
    "HEB.4.16",
    "GAL.6.2",
    "HEB.13.5",
    "JAS.1.5",
    "PSA.62.8",
    "PHP.4.7",
  ],
  harm: [
    "PSA.34.18",
    "ISA.43.2",
    "ROM.8.39",
    "HEB.4.16",
    "PSA.147.3",
    "PSA.139.10",
  ],
  conflict: [
    "COL.3.13",
    "JAS.1.19",
    "EPH.4.29",
    "ROM.12.18",
    "PHP.4.7",
    "PSA.62.8",
    "JAS.1.5",
  ],
  betrayal: [
    "PSA.147.3",
    "PSA.34.18",
    "HEB.4.16",
    "PSA.62.8",
    "ROM.8.39",
    "PSA.23.4",
  ],
  unclear: [
    "PSA.62.8",
    "JAS.1.5",
    "HEB.4.16",
    "1PE.5.7",
    "PSA.46.10",
    "MAT.6.34",
  ],
};
export const pathReferences = [...new Set(Object.values(versePaths).flat())];

// The verse for this entry: a theme's one verse, or on a verse path the step
// after the person's earlier entries on the same theme (counted from the
// journal on the device; nothing is sent anywhere). `themeOf` reads an
// entry's theme id (the journal's own reader, passed in by the caller).
export function journalVerseFor(
  entry: Entry,
  journal: Entry[],
  theme: { id: string; verse: string },
  themeOf: (entry: Entry) => string,
  available: (reference: string) => boolean = () => true,
) {
  const path = versePaths[theme.id]?.filter(available);
  if (!path?.length) return theme.verse;
  const earlier = journal.filter(
    (e) =>
      e.id !== entry.id &&
      !e.deletedAt &&
      e.createdAt < entry.createdAt &&
      themeOf(e) === theme.id,
  ).length;
  // Avoid the last two displayed verses even when adjacent themes overlap.
  // Saved snapshots are authoritative; never reselect an existing response.
  const recent = journal
    .filter(
      (e) => e.id !== entry.id && !e.deletedAt && e.createdAt < entry.createdAt,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 2)
    .map((e) => e.response?.reference)
    .filter(Boolean);
  const rotated = [
    ...path.slice(earlier % path.length),
    ...path.slice(0, earlier % path.length),
  ];
  return rotated.find((reference) => !recent.includes(reference)) ?? rotated[0];
}
