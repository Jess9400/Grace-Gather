import { useEffect, useRef } from "react";
import { useApp } from "../lib/state";
import { useSignedIn } from "../lib/account";
import { hasCompletedOnboarding } from "../lib/onboarding";
import {
  clearPendingFirstEntry,
  readPendingFirstEntry,
  takeProOffer,
} from "../lib/first-write";
import { proBillingUIEnabled, showUpgrade } from "../lib/membership";
import { track } from "../lib/analytics";

// The page someone wrote before making an account joins their journal as soon
// as they are signed in and set up. For a new member (onboarding just ended)
// the Pro offer follows once, right after their first reply is kept.
export default function FirstEntryHandoff() {
  const { profile, profileReady, journalLoading, saveEntry } = useApp();
  const signedIn = useSignedIn();
  const ready = !!signedIn && profileReady && !journalLoading && hasCompletedOnboarding(profile);
  // Tried once each time the app opens; a failure waits for the next start.
  const tried = useRef(false);
  useEffect(() => {
    if (!ready || tried.current) return;
    tried.current = true;
    void (async () => {
      const pending = await readPendingFirstEntry();
      if (!pending) return;
      await saveEntry(pending.entry, true);
      await clearPendingFirstEntry();
      track("first_reply_saved", { ai: pending.entry.guidance === "ai" });
      if (takeProOffer() && proBillingUIEnabled()) showUpgrade("pro");
    })().catch(() => {
      // Left waiting on the phone; the next start tries again.
    });
  }, [ready, saveEntry]);
  return null;
}
