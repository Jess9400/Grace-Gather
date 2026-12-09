import { backend } from "./backend";

// What a screen showed last, so it can show the same thing at once the next
// time it opens and refresh behind it, instead of starting empty.
//
// Kept in memory only, for this visit to the app: nothing is written to the
// phone's storage, and everything is dropped the moment a different person
// (or nobody) is signed in.
const kept = new Map<string, unknown>();
let owner: string | null | undefined;

backend?.auth.onAuthStateChange((_event, session) => {
  const user = session?.user.id ?? null;
  if (owner !== undefined && owner !== user) kept.clear();
  owner = user;
});

export function recall<T>(key: string | null | undefined): T | null {
  return key && kept.has(key) ? (kept.get(key) as T) : null;
}

export function remember<T>(key: string | null | undefined, value: T) {
  if (key) kept.set(key, value);
}

/** Add to what is remembered under a key without losing its other parts. */
export function rememberPart<T extends object>(key: string | null | undefined, part: Partial<T>) {
  if (key) kept.set(key, { ...((kept.get(key) as T | undefined) ?? {}), ...part });
}

export function forgetAll() {
  kept.clear();
}
