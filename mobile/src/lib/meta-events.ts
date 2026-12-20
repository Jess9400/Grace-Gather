import type { User } from "@supabase/supabase-js";
import { requireOptionalNativeModule } from "expo";
import { AppState, Platform } from "react-native";
import { getTrackingPermissionsAsync, requestTrackingPermissionsAsync } from "expo-tracking-transparency";

type Events = {
  configured: boolean;
  activate(): Promise<void>;
  registered(): Promise<void>;
  refreshPurchases(): Promise<void>;
};
const events = Platform.OS === "ios" ? requireOptionalNativeModule<Events>("GraceMetaEvents") : null;
const reported = new Set<string>();
let checking = false;
let requested = false;
let allowed = false;

async function checkPermission() {
  if (!events?.configured || checking || AppState.currentState !== "active") return;
  checking = true;
  allowed = false;
  try {
    let permission = await getTrackingPermissionsAsync();
    if (!requested && permission.status === "undetermined") {
      requested = true;
      permission = await requestTrackingPermissionsAsync();
    }
    // Native code checks ATT again and clears the consent date on denial.
    await events.activate();
    allowed = permission.granted;
  } catch {
    // Measurement must never prevent launch or sign-in.
  } finally {
    checking = false;
  }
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
  if (!events || !allowed || !user || user.is_anonymous) return;
  const confirmed = user.email_confirmed_at ?? user.confirmed_at;
  if (!confirmed || !user.last_sign_in_at) return;
  const delta = Date.parse(user.last_sign_in_at) - Date.parse(confirmed);
  if (Math.abs(delta) <= 1000 && !reported.has(user.id)) {
    reported.add(user.id);
    void events.registered().catch(() => reported.delete(user.id));
  }
}

export function refreshAdPurchases() {
  if (allowed) void events?.refreshPurchases().catch(() => {});
}
