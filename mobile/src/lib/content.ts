import catalog from "../generated/catalog.json";
export type Language = "en" | "pt" | "es" | "ru";
export type Tradition = "protestant" | "catholic" | "orthodox";
export type Mood =
  | "grateful"
  | "peaceful"
  | "hopeful"
  | "anxious"
  | "lonely"
  | "sad"
  | "overwhelmed"
  | "hopeless"
  | "unsure";
export type Localized = Record<Language, string>;
export interface Preferences {
  language: Language;
  scriptureLanguage: Language;
  tradition: Tradition;
  edition: string;
}
export interface Profile extends Preferences {
  deleteJournalChatsAfter90Days?: boolean;
  candlePractice?: boolean;
  weeklyCheckInAt?: string;
  journalAIConsentVersion?: string;
  churchLighting?: "auto" | "day" | "night";
  faithChoice?: Tradition | "exploring" | "unspecified";
  traditionQuestionVersion?: number;
  termsVersion?: number;
  name: string;
  city: string;
  region: string;
  country: string;
  intent: string;
  email: string;
  emailConsent: boolean;
  onboarded: boolean;
}
export interface JournalMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  actionId?: string;
  actionExplanation?: string;
  support?: boolean;
  createdAt?: string;
}
export interface JournalResponse {
  verse: import("./bible").ReadingVerse | null;
  // The theme verse (Hebrew/WEB numbering) the verse stands for; on a verse
  // path this is the step shown, which finds its explanation.
  reference?: string;
  actionId: string;
  actionTitle: string;
  invitation: string;
  actionPrompt?: string;
  reflection?: string;
}
export interface DeletedConversation {
  id: string;
  deletedAt: string;
  messages: JournalMessage[];
}
export interface Entry {
  conversation?: JournalMessage[];
  response?: JournalResponse;
  conversationUpdatedAt?: string;
  keepConversation?: boolean;
  chatCleanup?: { deleteAt: string; seenAt?: string };
  deletedConversations?: DeletedConversation[];
  deletedAt?: string;
  purgeRequestedAt?: string;
  id: string;
  createdAt: string;
  mood: Mood;
  guidance?: "general" | "selected" | "ai" | "local";
  sessionOnly?: boolean;
  feelings?: Record<string, number>;
  aiUnavailable?: boolean;
  passageIds?: string[];
  actionIds?: string[];
  themeId?: string;
  suggestedAction?: string;
  suggestedActionExplanation?: string;
  // A short personal reply to what was written (English, AI on).
  suggestedReflection?: string;
  text: string;
  audio?: string;
  action?: string;
  // One small step chosen after the verse; Home asks about it later.
  step?: import("./small-step").SmallStep;
  reflection?: string;
  // Earlier wordings, newest first, kept when an edit changes the text.
  revisions?: { text: string; savedAt: string }[];
  editedAt?: string;
  safety: boolean;
  prefs: Preferences;
}
export interface Resource {
  id: string;
  type?: string;
  category?: string;
  title: Localized;
  summary: Localized;
  body?: Localized;
  tags?: string[];
  tradition?: string;
  resources?: string[][];
  source?: string;
  provider?: string;
  format?: string;
  lang?: string;
  url?: string;
  lessons?: string[];
}
export const data = catalog;
export const languages: Record<Language, string> = {
  en: "English",
  pt: "Português",
  es: "Español",
  ru: "Русский",
};
export const moods: Mood[] = [
  "grateful",
  "peaceful",
  "hopeful",
  "anxious",
  "lonely",
  "sad",
  "overwhelmed",
  "hopeless",
  "unsure",
];
export const initialProfile: Profile = {
  language: "en",
  scriptureLanguage: "en",
  tradition: "protestant",
  edition: "web",
  name: "",
  city: "",
  region: "",
  country: "",
  intent: "faith",
  email: "",
  emailConsent: false,
  // Consent must be an affirmative choice, never a preselected default.
  journalAIConsentVersion: undefined,
  onboarded: false,
};
export function copy(language: Language, key: string): string {
  if (key === "explore")
    return { en: "Discover", pt: "Descobrir", es: "Descubrir", ru: "Обзор" }[
      language
    ];
  for (const source of [
    catalog.CONFESSION_COPY,
    catalog.PROFILE_COPY,
    catalog.COMMUNITY_COPY,
    catalog.FLOW_COPY,
    catalog.COPY,
  ]) {
    const result = (source[language] as Record<string, string>)[key];
    if (result) return result;
  }
  return key;
}
export const localized = (value: Localized | undefined, lang: Language) =>
  value?.[lang] ?? value?.en ?? "";
export function editionsFor(p: Preferences) {
  return data.editions.filter(
    (e) =>
      e.language === p.scriptureLanguage &&
      (e.traditions as string[]).includes(p.tradition),
  );
}
/**
 * When no Bible of a tradition exists in a language, another tradition's Bible
 * stands in, and says so in the reader's language (it is only offered there).
 */
export function standInNote(
  edition: { standIn?: Partial<Record<Tradition, string>> } | undefined,
  tradition: Tradition,
) {
  return edition?.standIn?.[tradition];
}
export function normalizeProfile(p: Profile): Profile {
  const normalized = { ...p, scriptureLanguage: p.language };
  const options = editionsFor(normalized);
  return {
    ...normalized,
    edition: options.some((e) => e.id === normalized.edition)
      ? normalized.edition
      : (options[0]?.id ?? ""),
  };
}
export function passagesFor(p: Preferences, mood: Mood) {
  const edition = editionsFor(p).find((e) => e.id === p.edition);
  if (!edition) return [];
  const theme = data.PATHS[mood].theme;
  return edition.passages
    .filter((v) => v.theme === theme)
    .sort(
      (a, b) =>
        Number("situations" in b && (b.situations as string[]).includes(mood)) -
        Number("situations" in a && (a.situations as string[]).includes(mood)),
    )
    .slice(0, 2)
    .map((v) => ({
      ...v,
      editionName: edition.name,
      attribution: edition.attribution,
      licenseUrl: edition.licenseUrl,
    }));
}
export function dailyVerse(p: Preferences) {
  const edition = editionsFor(p).find((e) => e.id === p.edition);
  if (!edition) return null;
  const day = new Date();
  const n = Math.floor(
    Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86400000,
  );
  return {
    ...edition.passages[n % edition.passages.length],
    editionName: edition.name,
  };
}
export { needsSupport } from "./safety";
const normalizeLocation = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
export function localOrganizations(p: Pick<Profile, "city" | "region" | "country">) {
  const city = normalizeLocation(p.city);
  const region = normalizeLocation(p.region);
  const country = p.country.trim().toUpperCase();
  if (!city || !country) return [];

  return data.ORGANIZATIONS.filter((organization) => {
    const locations: readonly { city: string; region: string; country?: string }[] =
      organization.locations;
    return locations.some((location) =>
      // Older catalog entries are all in Brazil.
      (location.country ?? "BR") === country &&
      normalizeLocation(location.city) === city &&
      (!region || normalizeLocation(location.region) === region)
    );
  });
}
