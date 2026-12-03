import type { Entry, Profile } from "./content";
import type { suggestJourney } from "./ai";
import type { resolveJournalResponse } from "./journal-response";
import { isMembershipLimit } from "./membership";

/** A denied guided entry is still a draft, never a saved fallback response. */
export async function submitJournalEntry(
  original: Entry,
  settings: Profile,
  history: Entry[],
  dependencies: {
    request?: () => ReturnType<typeof suggestJourney>;
    resolve: typeof resolveJournalResponse;
    save: (entry: Entry, keep?: boolean) => Promise<void>;
  },
) {
  let entry = original;
  if (dependencies.request) {
    try {
      const result = await dependencies.request();
      entry = {
        ...entry, mood: result.path, guidance: "ai", safety: result.support,
        passageIds: result.passageIds, actionIds: result.actionIds,
        themeId: result.themeId, suggestedAction: result.suggestedAction,
        suggestedActionExplanation: result.actionExplanation,
        suggestedReflection: result.reflection,
      };
    } catch (error) {
      // The server is authoritative, including if the allowance changed
      // between opening the composer and submitting from another device.
      if (isMembershipLimit(error)) throw error;
      entry = { ...entry, aiUnavailable: true };
    }
  }
  const response = await dependencies.resolve(entry, settings, history);
  await dependencies.save(
    response.verse || entry.safety ? { ...entry, response } : entry, true,
  );
  return entry;
}
