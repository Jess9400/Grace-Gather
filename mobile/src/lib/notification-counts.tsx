import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { backend } from "./backend";
import { useCommunity } from "./discussion-state";
import { createNotificationPoll } from "./notification-poll";
import { activitySnapshot, incomingFriendRequestCount, showsInNotifications } from "./activity-notices";
import type { FriendUnread, PeopleActivity } from "./people-activity";

export type UnreadCounts = {
  prayers: number;
  gatherings: number;
  messages: number;
  activity: number;
  moderation: number;
  people: PeopleActivity;
  friendThreads: FriendUnread[];
  friendRequests: number;
};
const emptyPeople: PeopleActivity = { group: 0, comments: 0, groupReview: 0, discussions: [] };
const Counts = createContext<UnreadCounts | null>(null);
const listeners = new Set<() => void>();
export function onNotificationRefresh(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
export function refreshPrayerBadges() {
  listeners.forEach((fn) => fn());
}

// Lives above the navigation stack: retained screens only read the shared count.
export function NotificationCountsProvider({ children }: { children: ReactNode }) {
  const { userId } = useCommunity();
  const [snapshot, setSnapshot] = useState<{ owner: string; counts: UnreadCounts } | null>(null);
  useEffect(() => {
    const db = backend;
    if (!db || !userId) return;
    let active = true;
    const poll = createNotificationPoll(async (signal) => {
      const [prayers, gatherings, messages, activity, people, friendThreads] = await Promise.all([
        db.rpc("prayer_unread").abortSignal(signal),
        db.rpc("gathering_notifications").abortSignal(signal),
        db.rpc("friend_unread").abortSignal(signal),
        activitySnapshot({ rpc: (name) => db.rpc(name).abortSignal(signal) }),
        db.rpc("people_activity").abortSignal(signal),
        db.rpc("friend_unread_list").abortSignal(signal),
      ]);
      if (!active || signal.aborted) return false;
      setSnapshot((previous) => {
        const old = previous?.owner === userId ? previous.counts
          : { prayers: 0, gatherings: 0, messages: 0, activity: 0, moderation: 0, people: emptyPeople, friendThreads: [], friendRequests: 0 };
        return { owner: userId, counts: {
          prayers: prayers.error ? old.prayers : Number(prayers.data) || 0,
          gatherings: gatherings.error ? old.gatherings : Number(gatherings.data?.unread) || 0,
          messages: messages.error ? old.messages : Number(messages.data) || 0,
          activity: activity.error ? old.activity : (activity.data?.items ?? [])
            .filter((item) => !item.is_read && showsInNotifications(item.kind)).length,
          people: people.error ? old.people : people.data ?? emptyPeople,
          friendThreads: friendThreads.error ? old.friendThreads : friendThreads.data ?? [],
          friendRequests: activity.error ? old.friendRequests
            : activity.data?.friendRequests ?? incomingFriendRequestCount(activity.data?.items ?? []),
          moderation: activity.error ? old.moderation : Number(activity.data?.pendingModeration) || 0,
        } };
      });
      return ![prayers, gatherings, messages, activity, friendThreads].some((result) => result.error)
        && (!people.error || people.error.code === "PGRST202");
    });
    poll.setActive(AppState.currentState !== "background" && AppState.currentState !== "inactive");
    listeners.add(poll.refresh);
    const sub = AppState.addEventListener("change", (state) => poll.setActive(state === "active"));
    return () => {
      active = false;
      poll.stop();
      listeners.delete(poll.refresh);
      sub.remove();
    };
  }, [userId]);
  return <Counts.Provider value={snapshot?.owner === userId ? snapshot.counts : null}>{children}</Counts.Provider>;
}

export function useUnreadCounts() {
  return useContext(Counts);
}
