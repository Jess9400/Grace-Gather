import { getItem, setItem } from "./storage";
import { membershipStatus, proBillingUIEnabled, showUpgrade } from "./membership";

// Pro is offered once, as a soft sheet, when someone returns Home after their
// first journal entry, and only when that entry was calm. Never after the
// support card, the abuse theme, or a sad, anxious, lonely, overwhelmed,
// hopeless or unclear entry. Never while purchases are switched off, and
// never to someone who is already Pro.
const KEY = "pro-first-entry-offer"; // "pending", then "shown"
const CALM = ["grateful", "peaceful", "hopeful"];

export function calmEntry(entry: { safety?: unknown; themeId?: string; mood?: string }) {
  return !entry.safety && entry.themeId !== "harm" && CALM.includes(entry.mood ?? "");
}

export async function noteFirstEntry(entry: { safety?: unknown; themeId?: string; mood?: string }) {
  if (!proBillingUIEnabled() || !calmEntry(entry)) return;
  if (await getItem(KEY)) return;
  await setItem(KEY, "pending");
}

/** Called when Home is on screen; opens the sheet at most once, ever. */
export async function offerOnHome(isStillHome: () => boolean = () => true) {
  if (!proBillingUIEnabled() || (await getItem(KEY)) !== "pending") return;
  await setItem(KEY, "shown");
  try {
    const member = await membershipStatus();
    if (member.admin || member.plan === "pro") return;
  } catch {
    return;
  }
  // A membership lookup can resolve after someone has moved to Bible reading.
  // Never let a Home promotion interrupt another screen.
  if (isStillHome()) showUpgrade("first_entry");
}
