import { useEffect } from "react";
import { router } from "expo-router";
import * as Notifications from "expo-notifications";
import { activityDestination } from "../lib/activity-notices";

Notifications.setNotificationHandler({
  handleNotification: async (notice) => {
    const screen = notice.request.content.data?.screen;
    // "week": a group that has just opened, or its morning question.
    const supported = screen === "admin" || screen === "notifications" || screen === "friends" || screen === "story" || screen === "week" || screen === "groups";
    return { shouldShowBanner: supported, shouldShowList: supported, shouldPlaySound: supported, shouldSetBadge: false };
  },
});

export default function ModeratorPushListener() {
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse) => {
      if (response.notification.request.content.data?.screen === "admin") router.push("/admin");
      else if (response.notification.request.content.data?.screen === "notifications") {
        const { discussion, thankYouItem, privateThanks } = response.notification.request.content.data;
        if (typeof thankYouItem === "string" && thankYouItem.length > 0 && thankYouItem.length <= 128
          && typeof privateThanks === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(privateThanks)) {
          router.push(activityDestination({ kind: "confession_thanks", target: thankYouItem, id: privateThanks }));
        } else if (typeof discussion === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(discussion)) {
          router.push({ pathname: "/discussion", params: { topic: discussion } });
        } else router.push("/notifications");
      }
      else if (response.notification.request.content.data?.screen === "friends") {
        const { chat, requests } = response.notification.request.content.data;
        if (typeof chat === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(chat))
          router.push({ pathname: "/friends", params: { view: "friendChats", chat } });
        else router.push({ pathname: "/friends", params: { view: "friends", ...(requests === "1" ? { requests } : {}) } });
      }
      else if (response.notification.request.content.data?.screen === "evening") {
        // The evening reminder: that day's Advent reading, or the journal.
        const date = response.notification.request.content.data?.advent;
        if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) router.push({ pathname: "/advent", params: { date } });
        else router.push("/(tabs)/diary");
      }
      else if (response.notification.request.content.data?.screen === "week") {
        const { groupId } = response.notification.request.content.data;
        if (typeof groupId === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(groupId))
          router.push({ pathname: "/week", params: { groupId } });
        else router.push("/week");
      }
      // A suggested group that closed, or a declined idea: the list of groups.
      else if (response.notification.request.content.data?.screen === "groups") router.push("/groups");
      else if (response.notification.request.content.data?.screen === "story") {
        const id = response.notification.request.content.data?.id;
        if (typeof id === "string" && /^testimony-[0-9a-f-]{36}$/i.test(id)) router.push({ pathname: "/story/[id]", params: { id, comments: "1" } });
      }
    };
    const last = Notifications.getLastNotificationResponse();
    if (last) { open(last); Notifications.clearLastNotificationResponse(); }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
  return null;
}
