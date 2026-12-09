import { backend, requireUser } from "./backend";
export type Membership = {
  plan: "free" | "pro";
  admin: boolean;
  entries: number;
  followups: number;
  studyRemaining: number;
  resetsAt: string;
  studyResetsAt: string;
  expiresAt: string | null;
  enforced: boolean;
  timeZone?: string;
};
export type UpgradeReason =
  | "pro"
  | "membership"
  // Offered once, gently, after a calm first journal entry.
  | "first_entry"
  | "journal_entry_limit"
  | "journal_followup_limit"
  | "week_group_limit"
  | "study_monthly_limit";
const subscribers = new Set<() => void>();
let lastReason: UpgradeReason | null = null;
export function showUpgrade(reason: UpgradeReason = "pro") {
  lastReason = reason;
  subscribers.forEach((fn) => fn());
}
export function closeUpgrade() {
  lastReason = null;
  subscribers.forEach((fn) => fn());
}
export function upgradeSnapshot() {
  return lastReason;
}
export function onUpgrade(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}
export function isMembershipLimit(error: unknown): error is Error {
  return (
    error instanceof Error &&
    [
      "pro_required",
      "journal_entry_limit",
      "journal_followup_limit",
      "study_monthly_limit",
    ].includes(error.message)
  );
}
export function upgradeForError(error: unknown) {
  if (isMembershipLimit(error)) {
    showUpgrade(
      error.message === "pro_required"
        ? "pro"
        : (error.message as UpgradeReason),
    );
    return true;
  }
  return false;
}
export async function membershipStatus(): Promise<Membership> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        const { client } = await requireUser();
        const { data, error } = await client.rpc("membership_status");
        if (error || !data) throw Error("membership_unavailable");
        return data as Membership;
      })(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Error("membership_unavailable")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function syncPurchases(): Promise<Membership> {
  const { client } = await requireUser();
  const { data, error } = await client.functions.invoke("membership-sync");
  if (error || !data) throw Error("membership_unavailable");
  return data as Membership;
}
// Build-time release guard: unfinished billing must not lock an existing app.
// This never bypasses the server's entitlement checks on protected resources.
//
// The web version always follows the server's switch. It has no checkout (its
// paywall points to the iPhone app), so there is nothing unfinished to guard,
// and it should not depend on a setting in the hosting dashboard: with limits
// on and this off, a Free member on the web would get bare errors instead of
// the paywall. While the server's switch is off, nothing changes for anyone.
const onWeb = typeof document !== "undefined";
export function proBillingUIEnabled() {
  return process.env.EXPO_PUBLIC_PRO_BILLING_ENABLED === "true" || onWeb;
}
async function proUnlocked() {
  if (!proBillingUIEnabled()) return true;
  try {
    const value = await membershipStatus();
    return value.enforced === false || value.admin || value.plan === "pro";
  } catch {
    /* No client profile or local preference can unlock Pro. The sheet offers Retry. */
    return false;
  }
}
export async function requireProAction(
  action: () => void,
  isActive = () => true,
) {
  const allowed = await proUnlocked();
  // A closed study sheet must not reopen content or show a late paywall.
  if (!isActive()) return false;
  if (allowed) {
    action();
    return true;
  }
  showUpgrade();
  return false;
}
// Daily allowances reset at the member's local midnight; the server learns
// the time zone from the device.
export async function syncTimeZone() {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!zone) return;
  const { client } = await requireUser();
  await client.rpc("set_time_zone", { p_time_zone: zone });
}
export function subscribeMembershipAccount(onChange: () => void) {
  let owner: string | null | undefined;
  return backend?.auth.onAuthStateChange((event, session) => {
    const next = session?.user.id ?? null;
    if (event === "SIGNED_OUT" || (owner !== undefined && next !== owner))
      onChange();
    owner = next;
  }).data.subscription;
}
