import { useCallback, useEffect, useRef } from "react";
import { AppState } from "react-native";
import { backend } from "./backend";

// Live delivery for a group that is on screen. When someone's message has
// passed its safety check, their phone sends a signal to the others, who then
// fetch the new messages the usual way (the server still decides who may read
// what). The signal is empty: no text, no name, no account. Only the group's
// own random id names the line, and only its members know that id.
//
// It is a shortcut, not the source of truth: if the line is down or a signal
// is missed, the screen's regular refresh still brings the message.
export function useWeekLive(groupId: string | undefined, onNew: () => void) {
  const latest = useRef(onNew);
  useEffect(() => {
    latest.current = onNew;
  }, [onNew]);
  const line = useRef<{ send: () => void } | null>(null);
  useEffect(() => {
    const client = backend;
    if (!client || !groupId) return;
    let channel: ReturnType<typeof client.channel> | null = null;
    let lastSignal = 0;
    const join = () => {
      if (channel) return;
      const joined = client.channel(`week-room:${groupId}`, {
        config: { broadcast: { self: false } },
      });
      joined.on("broadcast", { event: "new" }, () => {
        // Several people answering at once need one refresh, not one each.
        const now = Date.now();
        if (now - lastSignal < 800) return;
        lastSignal = now;
        latest.current();
      });
      joined.subscribe();
      channel = joined;
      line.current = {
        send: () => void joined.send({ type: "broadcast", event: "new", payload: {} }).catch(() => {}),
      };
    };
    const leave = () => {
      if (channel) void client.removeChannel(channel);
      channel = null;
      line.current = null;
    };
    if (AppState.currentState === "active") join();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        join();
        // Anything sent while the app was in the background.
        latest.current();
      } else leave();
    });
    return () => {
      sub.remove();
      leave();
    };
  }, [groupId]);
  /** Tell the others in the group there is something new to fetch. */
  return useCallback(() => line.current?.send(), []);
}
