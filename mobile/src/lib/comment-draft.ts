// Carry a single unsent guest comment through sign-in and onboarding. Keep
// it out of routes, analytics, and account storage. Web reloads stay in-tab.
const key = "shared-discussion-draft";
let pending: { topic: string; text: string; expires: number } | undefined;

export function saveCommentDraft(topic: string, text: string) {
  pending = { topic, text, expires: Date.now() + 30 * 60_000 };
  try {
    globalThis.sessionStorage?.setItem(key, JSON.stringify(pending));
  } catch {
    // In restricted browsers and native apps the memory copy is sufficient.
  }
}

export function readCommentDraft(topic: string) {
  try {
    const stored = globalThis.sessionStorage?.getItem(key);
    if (!pending && stored) pending = JSON.parse(stored);
  } catch {
    // Storage is optional.
  }
  return pending?.topic === topic &&
    pending.expires > Date.now() &&
    typeof pending.text === "string"
    ? pending.text.slice(0, 2000)
    : "";
}

export function clearCommentDraft(topic: string) {
  if (pending?.topic !== topic) return;
  pending = undefined;
  try {
    globalThis.sessionStorage?.removeItem(key);
  } catch {
    // Storage is optional.
  }
}
