import { Language } from "./content";
import { DEFAULT_TIME, type ReminderTime } from "./evening-reminder";
import type { WeekReminder } from "./week-reminder";
export async function enableReminder(_language: Language, _time?: ReminderTime) {
  throw new Error("Reminders are available in the iPhone app.");
}
export async function disableReminder() {}
export async function remindersEnabled() {
  return false;
}
export async function reminderTime(): Promise<ReminderTime> {
  return DEFAULT_TIME;
}
export async function refreshReminder(_language: Language) {}
export async function weekMorningsOn() {
  return false;
}
export async function refreshWeekMornings(_plan: WeekReminder[]) {}
export async function enableWeekMornings(_plan: WeekReminder[]) {
  return false;
}
export async function disableWeekMornings() {}
export async function registerGatheringPush() {
  throw new Error("Push notifications are available in the iPhone app.");
}

export async function disableGatheringPush() {}
export async function registerModeratorPush() { throw new Error("Phone alerts are available in the iPhone app."); }
export async function disableModeratorPush() {}
export async function moderatorPushEnabled() { return false; }
export async function forgetModeratorPush() {}
export async function registerMemberPush(_language: Language) { throw new Error("Phone alerts are available in the iPhone app."); }
export async function disableMemberPush() {}
export async function memberPushEnabled() { return false; }
export async function forgetMemberPush() {}

export async function memberPushPermission() {
  return { granted: false, canAskAgain: false };
}
