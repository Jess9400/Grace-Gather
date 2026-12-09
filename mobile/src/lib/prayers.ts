import { useCallback, useRef, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { requireUser } from "./backend";
import { useCommunity } from "./discussion-state";
import { refreshPrayerBadges, useUnreadCounts } from "./notification-counts";
import { recall, remember } from "./remember";
export { refreshPrayerBadges, useUnreadCounts, type UnreadCounts } from "./notification-counts";
export type Prayer = {
  id: string;
  theme: string;
  reason: string;
  alias: string;
  starts_at: string;
  scheduled: boolean;
  status: string;
  own: boolean;
  review_reason: string;
  count: number;
  prayed: boolean;
  reports?: string[];
};
export type PrayerNotice = {
  id: string;
  kind: string;
  is_read: boolean;
  created_at: string;
  request: Prayer;
};
export type PrayerSnapshot = {
  enabled: boolean;
  moderator: boolean;
  requests: Prayer[];
  mine: Prayer[];
  notices: PrayerNotice[];
  review: Prayer[];
};
export function usePrayerUnread() {
  const counts = useUnreadCounts();
  return counts
    ? counts.prayers + counts.gatherings + counts.activity + counts.moderation + counts.people.groupReview
    : 0;
}
export function usePrayers() {
  const { userId } = useCommunity();
  const [data, setData] = useState<PrayerSnapshot | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const generation = useRef(0),
    working = useRef(false);
  const load = useCallback(async () => {
    const ticket = ++generation.current;
    if (!userId) {
      setData(null);
      return;
    }
    try {
      const { client } = await requireUser();
      const { data, error } = await client.rpc("prayer_snapshot");
      if (error) throw error;
      remember(`prayers:${userId}`, data);
      if (ticket === generation.current) {
        setData(data);
        setError("");
      }
    } catch {
      if (ticket === generation.current)
        setError("Prayers could not load. Please try again.");
    }
  }, [userId]);
  useFocusEffect(
    useCallback(() => {
      void load();
      const timer = setInterval(() => {
        if (AppState.currentState === "active") void load();
      }, 30000);
      return () => {
        clearInterval(timer);
        generation.current++;
      };
    }, [load]),
  );
  async function act(
    action: string,
    id: string | null = null,
    body: Record<string, unknown> = {},
  ) {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setError("");
    try {
      const { client } = await requireUser();
      const { data: result, error } = await client.rpc("prayer_command", {
        p_action: action,
        p_id: id,
        p_data: body,
      });
      if (error) throw error;
      if (action === "create" && result?.id) {
        // The request is already saved. A failed screen leaves it in manual review;
        // never treat a screening outage as a failed creation and invite duplicates.
        // The check runs behind the screen: the request shows as soon as it
        // is saved, and the list refreshes again when the check has finished.
        void client.functions
          .invoke("prayer-moderate", { body: { postId: result.id } })
          .then(() => load(), () => { /* Pending review remains the safe default. */ });
      }
      await load();
      refreshPrayerBadges();
      return true;
    } catch (e) {
      setError(
        e && typeof e === "object" && "message" in e
          ? String(e.message)
          : "Please try again.",
      );
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  }
  // Until the fresh answer arrives, what was shown last time.
  const shown = data ?? (userId ? recall<PrayerSnapshot>(`prayers:${userId}`) : null);
  return { data: shown, error, busy, userId, load, act };
}
