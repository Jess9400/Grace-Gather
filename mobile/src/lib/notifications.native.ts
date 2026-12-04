import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { Language } from "./content";
import { label } from "./labels";
import { backend } from "./backend";
import { getItem, setItem, removeItem } from "./storage";
import { Platform } from "react-native";
import { canUseRemotePush } from "./push-availability";
import {
  eveningPlan,
  formatTime,
  parseTime,
  REMINDER_PREFIX,
  type ReminderTime,
} from "./evening-reminder";
import { WEEK_REMINDER_PREFIX, type WeekReminder } from "./week-reminder";
function requireRemotePush() {
  if (!canUseRemotePush(Platform.OS, process.env.EXPO_PUBLIC_ANDROID_REMOTE_PUSH_ENABLED))
    throw new Error("Phone alerts are not available in this test build.");
}
// The evening reminder (see evening-reminder.ts): the next two weeks of
// evenings, each with its own line, at the time the person chose.
const TIME_KEY = "evening-reminder-time";
async function scheduledReminders() {
  return (await Notifications.getAllScheduledNotificationsAsync()).filter(
    (x) => x.identifier === "away-daily" || x.identifier.startsWith(REMINDER_PREFIX),
  );
}
async function scheduleEvenings(language: Language, time: ReminderTime) {
  for (const old of await scheduledReminders())
    await Notifications.cancelScheduledNotificationAsync(old.identifier);
  for (const item of eveningPlan(language, time))
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: { title: item.title, body: item.body, data: item.data, sound: false },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at },
    });
}
export async function enableReminder(language: Language, time?: ReminderTime) {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted")
    throw new Error(label(language, "notificationsDenied"));
  const chosen = time ?? parseTime(await getItem(TIME_KEY));
  await setItem(TIME_KEY, formatTime(chosen));
  await scheduleEvenings(language, chosen);
}
export async function disableReminder() {
  for (const old of await scheduledReminders())
    await Notifications.cancelScheduledNotificationAsync(old.identifier);
}
export async function remindersEnabled() {
  return (await scheduledReminders()).length > 0;
}
export async function reminderTime() {
  return parseTime(await getItem(TIME_KEY));
}
/** Plans the next two weeks again (on each app start), only if it is on. */
export async function refreshReminder(language: Language) {
  if (!(await remindersEnabled())) return;
  const { status } = await Notifications.getPermissionsAsync();
  if (status !== "granted") return;
  await scheduleEvenings(language, parseTime(await getItem(TIME_KEY)));
}
// Morning notifications for a one-week group (see week-reminder.ts). They are
// on only after the person asks for them, and are planned again whenever the
// app learns something new about the group.
const WEEK_KEY = "week-mornings";
async function clearWeekMornings() {
  for (const old of await Notifications.getAllScheduledNotificationsAsync())
    if (old.identifier.startsWith(WEEK_REMINDER_PREFIX))
      await Notifications.cancelScheduledNotificationAsync(old.identifier);
}
export async function weekMorningsOn() {
  return (
    (await getItem(WEEK_KEY)) === "on" &&
    (await Notifications.getPermissionsAsync()).status === "granted"
  );
}
/** Plans the group's mornings again; does nothing unless they are on. */
export async function refreshWeekMornings(plan: WeekReminder[]) {
  if (!(await weekMorningsOn())) return;
  await clearWeekMornings();
  for (const item of plan)
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: { title: item.title, body: item.body, data: item.data, sound: false },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at },
    });
}
/** Asks for permission if needed; false when the person or the phone says no. */
export async function enableWeekMornings(plan: WeekReminder[]) {
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return false;
  await setItem(WEEK_KEY, "on");
  await refreshWeekMornings(plan);
  return true;
}
export async function disableWeekMornings() {
  await setItem(WEEK_KEY, "off");
  await clearWeekMornings();
}
export async function registerGatheringPush() {
  requireRemotePush();
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId || !backend)
    throw new Error("Notifications are unavailable right now. Please try again later.");
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted")
    throw new Error("Notification permission was not granted.");
  const {
    data: { user },
  } = await backend.auth.getUser();
  if (!user) throw new Error("Sign in first.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await backend
    .from("devices")
    .upsert({ user_id: user.id, token, enabled: true });
  if (error) throw error;
  await setItem("gathering-push-token", token);
}

export async function disableGatheringPush() {
  const token = await getItem("gathering-push-token");
  if (token && backend) {
    const {
      data: { user },
    } = await backend.auth.getUser();
    if (user) {
      const { error } = await backend
        .from("devices")
        .delete()
        .eq("user_id", user.id)
        .eq("token", token);
      if (error) throw error;
    }
  }
  await removeItem("gathering-push-token");
}

export async function registerModeratorPush() {
  requireRemotePush();
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId || !backend) throw new Error("Notifications are unavailable right now. Please try again later.");
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") throw new Error("Notification permission was not granted.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await backend.rpc("moderator_push_device", { p_token: token, p_enable: true });
  if (error) throw error;
  await setItem("moderator-push-token", token);
}

export async function disableModeratorPush() {
  const token = await getItem("moderator-push-token");
  if (token && backend) {
    const { error } = await backend.rpc("moderator_push_device", { p_token: token, p_enable: false });
    if (error) throw error;
  }
  await removeItem("moderator-push-token");
}

export async function moderatorPushEnabled() {
  const token = await getItem("moderator-push-token");
  if (!token || !backend || (await Notifications.getPermissionsAsync()).status !== "granted") return false;
  const { data, error } = await backend.rpc("moderator_push_enabled", { p_token: token });
  if (error) throw error;
  return data === true;
}
export async function forgetModeratorPush() { await removeItem("moderator-push-token"); }

export async function registerMemberPush(language: Language) {
  requireRemotePush();
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId || !backend) throw new Error("Phone alerts are unavailable right now. Please try again later.");
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") throw new Error("Notification permission was not granted.");
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  const { error } = await backend.rpc("member_push_device", { p_token: token, p_enable: true, p_language: language });
  if (error) throw error;
  await setItem("member-push-token", token);
}

export async function disableMemberPush() {
  const token = await getItem("member-push-token");
  if (token && backend) {
    const { error } = await backend.rpc("member_push_device", { p_token: token, p_enable: false, p_language: "en" });
    if (error) throw error;
  }
  await removeItem("member-push-token");
}

export async function memberPushEnabled() {
  const token = await getItem("member-push-token");
  if (!token || !backend || (await Notifications.getPermissionsAsync()).status !== "granted") return false;
  const { data, error } = await backend.rpc("member_push_enabled", { p_token: token });
  if (error) throw error;
  return data === true;
}
export async function forgetMemberPush() { await removeItem("member-push-token"); }

export async function memberPushPermission() {
  const permission = await Notifications.getPermissionsAsync();
  return {
    granted: permission.status === "granted",
    canAskAgain: permission.canAskAgain,
  };
}
