import {
  passagesFor,
  type Entry,
  type Profile,
  type JournalResponse,
} from "./content";
import {
  collectionFor,
  ensureCollection,
  getReadingVerse,
  themeVerse,
  type ReadingVerse,
} from "./bible";
import { journalAction, journalTheme } from "./journal-guidance";
import { journalVerseFor } from "./journal-verse-path";
import { journalActionCopy } from "./journal-copy";
import { journalScripture } from "./journal-verse-reference";
import {
  availableJournalAction,
  needsActivityCheck,
} from "./journal-gathering";
import { refreshPortuguesePrayerCopy } from "./journal-prayer-copy";
import { safeReflection } from "./llm-contract";

export async function resolveJournalResponse(
  entry: Entry,
  profile: Profile,
  journal: Entry[] = [],
): Promise<JournalResponse> {
  if (entry.response) {
    if (!needsActivityCheck(entry.response.actionId))
      return refreshPortuguesePrayerCopy(entry.response, entry.prefs.language);
    const theme = journalTheme(entry);
    const safeAction = await availableJournalAction(
      entry.response.actionId,
      theme.id,
      entry.prefs.language,
      entry.text,
    );
    if (safeAction === entry.response.actionId) return entry.response;
    const copy = journalActionCopy(
      entry.prefs.language,
      theme.id,
      safeAction ?? "A08",
    );
    return {
      ...entry.response,
      actionId: safeAction ?? "A08",
      actionTitle: copy.title,
      invitation: copy.invitation,
      actionPrompt: copy.prompt,
    };
  }
  const theme = journalTheme(entry),
    collection = collectionFor(entry.prefs);
  // Filter before selecting: a smaller passage edition rotates through its
  // available thematic verses instead of repeatedly falling back to one.
  if (collection && !entry.safety) {
    try {
      await ensureCollection(collection);
    } catch {
      /* Bundled passage fallback below. */
    }
  }
  const step = journalVerseFor(
    entry,
    journal,
    theme,
    (e) => journalTheme(e).id,
    (reference) =>
      !!(
        (collection && journalScripture(collection, reference)) ||
        themeVerse(entry.prefs, reference)
      ),
  );
  const references = [...new Set([step, theme.verse])];
  let verse: ReadingVerse | null = null,
    reference: string | undefined;
  for (const candidate of references) {
    if (entry.safety || verse) break;
    if (collection) {
      try {
        await ensureCollection(collection);
        verse = journalScripture(collection, candidate);
      } catch {
        /* Use the licensed, bundled fallback if a collection cannot load. */
      }
    }
    if (!verse) verse = themeVerse(entry.prefs, candidate);
    if (verse) reference = candidate;
  }
  if (!entry.safety && !verse) {
    const candidates = passagesFor(entry.prefs, entry.mood);
    const fallback =
      candidates.find((v) => entry.passageIds?.includes(v.id)) ?? candidates[0];
    if (fallback) verse = getReadingVerse(fallback.id);
  }
  const proposed = journalAction(entry, profile, journal);
  const actionId =
    (await availableJournalAction(
      proposed,
      theme.id,
      entry.prefs.language,
      entry.text,
    )) ?? "A08";
  const lang = entry.prefs.language;
  const action = journalActionCopy(lang, theme.id, actionId);
  return {
    verse,
    reference,
    actionId,
    actionTitle: action.title,
    invitation:
      entry.suggestedAction === actionId &&
      typeof entry.suggestedActionExplanation === "string" &&
      entry.suggestedActionExplanation.trim() &&
      entry.suggestedActionExplanation.length <= 240
        ? entry.suggestedActionExplanation
        : action.invitation,
    actionPrompt: action.prompt,
    ...(safeReflection(entry.suggestedReflection)
      ? { reflection: safeReflection(entry.suggestedReflection) }
      : {}),
  };
}
