import { usageDataShared } from "./analytics";
import type { User } from "@supabase/supabase-js";
const key = "gg.publicLink";
function code(topic: string) {
  const q = new URLSearchParams(location.search);
  const id = q.get("gg") || "";
  return q.get("topic") === topic && /^[a-z0-9][a-z0-9-]{1,24}$/.test(id)
    ? id
    : "";
}
function permitted() {
  return (
    navigator.doNotTrack !== "1" &&
    !(navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl &&
    usageDataShared()
  );
}
function send(id: string, event: string) {
  try {
    if (!id || !permitted()) return;
    void fetch("/mkt/event/" + id + "?event=" + event, {
      method: "POST",
      credentials: "omit",
      referrerPolicy: "origin",
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* Never interrupt a reader. */
  }
}
export function campaignView(topic: string) {
  try {
    send(code(topic), "view");
  } catch {}
}
export function campaignEvent(event: string, topic: string) {
  try {
    const id = code(topic);
    if (event === "signin") {
      sessionStorage.removeItem(key);
      if (id && permitted())
        sessionStorage.setItem(
          key,
          JSON.stringify({ id, until: Date.now() + 30 * 60 * 1000 }),
        );
    }
    send(id, event);
  } catch {}
}
export function campaignRegistration(user: User | null) {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (!value || !user || user.is_anonymous) return;
    const { id, until } = JSON.parse(value);
    const delta =
      Date.parse(user.last_sign_in_at || "") -
      Date.parse(user.email_confirmed_at || user.confirmed_at || "");
    if (
      until > Date.now() &&
      Math.abs(delta) <= 1000 &&
      /^[a-z0-9][a-z0-9-]{1,24}$/.test(id)
    )
      send(id, "signup");
  } catch {}
}
export function campaignStore(topic: string) {
  try {
    const id = code(topic);
    if (id && permitted())
      return "https://app.graceandgather.online/mkt/store/" + id;
  } catch {}
  return "https://apps.apple.com/app/id6833897169";
}
