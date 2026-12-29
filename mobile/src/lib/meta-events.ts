import type { User } from "@supabase/supabase-js";
import { requireOptionalNativeModule } from "expo";
import { AppState, Platform } from "react-native";
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from "expo-tracking-transparency";

type Events = {
  configured: boolean;
  googleSharing?(enabled: boolean): Promise<void>;
  appleLaunch(): Promise<void>;
  appleRegistration(): Promise<void>;
  activate(): Promise<void>;
  registered(): Promise<boolean>;
  refreshPurchases(): Promise<void>;
};
const events = Platform.OS === "ios" ? requireOptionalNativeModule<Events>("GraceMetaEvents") : null;
const appleReported = new Set<string>();
const reported = new Set<string>();
let checking: Promise<void> | undefined;
let requested = false;
let allowed = false;

function checkPermission() {
  if (!events?.configured || checking || AppState.currentState !== "active") return;
  // StoreKit needs no advertising identifier or Meta authorization.
  void events.appleLaunch().catch(() => {});
  checking = refreshPermission(events).finally(() => { checking = undefined; });
}

async function refreshPermission(native: Events) {
  try {
    let permission = await getTrackingPermissionsAsync();
    if (!requested && permission.status === "undetermined") {
      requested = true;
      permission = await requestTrackingPermissionsAsync();
    }
    // Native code checks ATT again and clears the consent date on denial.
    if (native.googleSharing) {
      try {
        const { googleUsageAllowed } = await import("./analytics");
        await native.googleSharing(permission.granted && await googleUsageAllowed());
      } catch { /* Google setup must not interrupt Meta or StoreKit. */ }
    }
    await native.activate();
    allowed = permission.granted;
  } catch {
    // Measurement must never prevent launch or sign-in.
    allowed = false;
  }
}

export function setGoogleSharing(enabled: boolean) {
  return events?.googleSharing?.(enabled).catch(() => {});
}

export function observeAdPermission() {
  if (!events?.configured) return;
  void checkPermission();
  const listener = AppState.addEventListener("change", (state) => {
    if (state === "active") void checkPermission();
  });
  return () => listener.remove();
}

// Supabase writes the first confirmation and first successful sign-in together.
// Only called by successful OTP/Apple exchanges, never session rehydration.
export function completedRegistration(user: User | null) {
  if (!events?.configured || !user || user.is_anonymous) return;
  const confirmed = user.email_confirmed_at ?? user.confirmed_at;
  if (!confirmed || !user.last_sign_in_at) return;
  const delta = Date.parse(user.last_sign_in_at) - Date.parse(confirmed);
  if (!Number.isFinite(delta) || Math.abs(delta) > 1000) return;
  if (!appleReported.has(user.id)) {
    appleReported.add(user.id);
    void events.appleRegistration().catch(() => appleReported.delete(user.id));
  }
  if (allowed && !reported.has(user.id)) {
    reported.add(user.id);
    // Apple Sign In can resolve during the foreground permission refresh.
    // Wait for that check, but never replay a pre-consent registration.
    const native = events;
    const id = user.id;
    const send = async () => {
      if (checking) await checking;
      if (!allowed || !(await native.registered())) reported.delete(id);
    };
    void send().catch(() => reported.delete(id));
  }
}

export function refreshAdPurchases() {
  if (!events?.configured) return;
  const native = events;
  const refresh = async () => {
    if (checking) await checking;
    // Swift checks ATT again before any Meta SDK call.
    await native.refreshPurchases();
  };
  void refresh().catch(() => {});
}
