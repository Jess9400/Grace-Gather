import { randomUUID } from "expo-crypto";
import * as storage from "./storage";
import { backend } from "./backend";
import { AI_CONSENT_VERSION } from "./ai-copy";
import { validateSuggestion } from "./llm-contract";
import type { Entry, Profile } from "./content";

// A new person's very first screen: they write how they feel and get a verse
// and one small step before making an account. Their page waits here, in the
// phone's encrypted store, until they sign in; then it joins their journal.
const ENTRY_KEY = "first-write-entry";
const DEVICE_KEY = "first-write-device";
export const FIRST_WRITE_LIMIT = 2000;

export type PendingFirstEntry = {
  entry: Entry;
  // They agreed to AI on that screen: onboarding shows the same switch already
  // on, where they can still turn it off before it is saved to the account.
  aiConsented: boolean;
};

export async function savePendingFirstEntry(pending: PendingFirstEntry) {
  await storage.setItem(ENTRY_KEY, JSON.stringify(pending));
}
export async function readPendingFirstEntry(): Promise<PendingFirstEntry | null> {
  try {
    const value = await storage.getItem(ENTRY_KEY);
    if (!value) return null;
    const parsed = JSON.parse(value) as PendingFirstEntry;
    if (!parsed?.entry || typeof parsed.entry.id !== "string" || typeof parsed.entry.text !== "string") return null;
    return { entry: parsed.entry, aiConsented: parsed.aiConsented === true };
  } catch {
    return null;
  }
}
export async function clearPendingFirstEntry() {
  await storage.removeItem(ENTRY_KEY).catch(() => {});
}

// A random ID for this phone, only so the server can hold it to one reply.
// It is not linked to the account and the server keeps only a salted hash.
async function deviceId() {
  const known = await storage.getItem(DEVICE_KEY).catch(() => null);
  if (known) return known;
  const made = randomUUID();
  await storage.setItem(DEVICE_KEY, made);
  return made;
}

// The one AI reply before an account. Only called after the person tapped
// "Allow AI guidance" on the screen. Any failure (the day's limit, no
// connection) is thrown, and the screen gives the verse without AI instead.
export async function requestFirstReply(text: string, profile: Profile) {
  if (!backend) throw Error("unconnected");
  const { data, error } = await backend.functions.invoke("llm-journey?first=1", {
    body: {
      text: text.slice(0, FIRST_WRITE_LIMIT),
      device: await deviceId(),
      consentVersion: AI_CONSENT_VERSION,
      preferences: {
        language: profile.language,
        scriptureLanguage: profile.scriptureLanguage,
        tradition: profile.tradition,
        edition: profile.edition,
        candlePractice: false,
      },
    },
  });
  if (error) throw Error("ai_unavailable");
  if (typeof data?.support !== "boolean") throw Error("invalid_response");
  if (data.support)
    return { path: "unsure" as const, passageIds: [], actionIds: [], support: true };
  return { ...validateSuggestion(data, profile), support: false };
}

// Onboarding sets this as it finishes for someone who brought a first page,
// so the Pro offer is shown once, right after their page is saved.
let offerAfterSave = false;
export function offerProAfterFirstEntry() {
  offerAfterSave = true;
}
export function takeProOffer() {
  const due = offerAfterSave;
  offerAfterSave = false;
  return due;
}
