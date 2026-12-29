import { Platform } from "react-native";
import PostHog from "posthog-react-native";

// Product analytics with PostHog, privacy first:
// - only the named events below, with small fixed details (never text a
//   person wrote, names, emails or message content);
// - no automatic tap capture, no heatmaps, no session recording;
// - the person is known only by their anonymous account ID;
// - anyone can switch it off in Profile, and it is off in development.
// The project key is public by design (it can only send events), so it is
// kept here as the default; a build setting can replace it.
const KEY =
  process.env.EXPO_PUBLIC_POSTHOG_KEY ||
  "phc_ALp8kk5tqePqsJM4rdadxR2fMRS9A2ZprRe77vQuqnrA";
const HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST || "https://eu.i.posthog.com";

export type AnalyticsEvent =
  | "onboarding_completed"
  | "intro_finished"
  | "church_entered"
  | "journal_entry_saved"
  | "candle_lit"
  | "prayer_request_created"
  | "prayed_for_someone"
  | "gathering_created"
  | "gathering_joined"
  | "friend_link_shared"
  | "friend_added"
  | "friend_request_sent"
  | "home_notice_opened"
  // The way in and the way to Pro, so the founders can see where people stop.
  // App installs and opens are counted by PostHog itself (lifecycle events).
  | "sign_in_viewed"
  | "signed_in"
  | "small_step_opened"
  | "paywall_viewed"
  | "purchase_started"
  | "purchase_completed"
  | "purchase_failed"
  | "restore_completed"
  | "reminder_enabled"
  | "reminder_offer_declined"
  | "verse_shared"
  // Joined a one-week group (only the topic, never what is written there).
  | "week_joined"
  // Suggested a group (nothing about what it is).
  | "week_group_suggested";
// Only short, fixed values: a kind, a language, a yes/no, a count.
type Detail = string | number | boolean;

// The browser has no file storage for PostHog; use the page's own storage,
// and carry on in memory when the browser keeps none (private mode).
const webStorage = {
  getItem: (key: string) => {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  setItem: (key: string, value: string) => {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* Not kept in this browser. */
    }
  },
};

let client: PostHog | null | undefined;
function posthog() {
  if (client !== undefined) return client;
  if (!KEY || (typeof __DEV__ !== "undefined" && __DEV__)) return (client = null);
  try {
    client = new PostHog(KEY, {
      host: HOST,
      enableSessionReplay: false,
      personProfiles: "identified_only",
      preloadFeatureFlags: false,
      // PostHog adds the address the app was opened with to "Application
      // Opened". Gathering, guest-speaker and friend links carry private
      // tokens there, so addresses never leave the phone.
      before_send: withoutAddresses,
      ...(Platform.OS === "web" ? { customStorage: webStorage } : {}),
    });
  } catch {
    client = null;
  }
  return client;
}

// Every property that can hold an address (and so a private link token).
const ADDRESS = /^(?:url|\$current_url|\$referrer|\$referring_domain|\$pathname|\$initial_current_url|\$initial_referrer|\$initial_referring_domain|\$initial_pathname)$/;
type Fields = Record<string, unknown> | undefined;
const strip = (fields: Fields) =>
  fields &&
  Object.fromEntries(Object.entries(fields).filter(([key]) => !ADDRESS.test(key)));
export function withoutAddresses<
  T extends { properties?: Fields; $set?: Fields; $set_once?: Fields },
>(event: T): T {
  const next = { ...event };
  // Only fields the event already has, so nothing new appears on it.
  for (const key of ["properties", "$set", "$set_once"] as const)
    if (next[key]) next[key] = strip(next[key]) as T[typeof key];
  return next;
}

/** Records one named event. Never pass anything a person wrote. */
export function track(event: AnalyticsEvent, details?: Record<string, Detail>) {
  try {
    posthog()?.capture(event, details);
  } catch {
    /* Analytics never gets in the way. */
  }
}

/** Links events to the signed-in account's anonymous ID, or forgets it. */
export function identifyAccount(accountId: string | null) {
  try {
    const ph = posthog();
    if (!ph) return;
    if (accountId) ph.identify(accountId);
    else ph.reset();
  } catch {
    /* Analytics never gets in the way. */
  }
}

/** Starts analytics early, so app opens are counted. */
export function startAnalytics() {
  posthog();
}
export function analyticsAvailable() {
  return !!posthog();
}
export function usageDataShared() {
  return !posthog()?.optedOut;
}
export async function googleUsageAllowed() {
  const ph = posthog();
  if (!ph) return false;
  await ph.ready();
  return !ph.optedOut;
}
export async function shareUsageData(on: boolean) {
  const ph = posthog();
  if (!ph) return;
  const { setGoogleSharing } = await import("./meta-events");
  if (!on) await setGoogleSharing(false);
  if (on) await ph.optIn();
  else await ph.optOut();
  if (on) await setGoogleSharing(true);
}
