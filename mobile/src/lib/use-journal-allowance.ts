import { useCallback, useState } from "react";
import { AppState } from "react-native";
import { useFocusEffect } from "expo-router";
import { backend } from "./backend";
import { membershipStatus, proBillingUIEnabled, subscribeMembershipAccount, type Membership } from "./membership";

/** Refresh after saved replies, returning to the entry, or local midnight. */
export function useJournalAllowance(signedIn: boolean | null, revision: string) {
  const [member, setMember] = useState<Membership | null>(null);
  const enabled = !!backend && signedIn === true && proBillingUIEnabled();
  useFocusEffect(useCallback(() => {
    if (!enabled || !revision) return;
    let active = true, sequence = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      const ticket = ++sequence;
      clearTimeout(timer);
      try {
        const next = await membershipStatus();
        if (!active || ticket !== sequence) return;
        setMember(next);
        const untilReset = Date.parse(next.resetsAt) - Date.now();
        if (Number.isFinite(untilReset))
          timer = setTimeout(() => void refresh(), Math.min(86400000, Math.max(1000, untilReset + 1000)));
      } catch {
        if (active && ticket === sequence) setMember(null);
      }
    }
    void refresh();
    const foreground = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    const account = subscribeMembershipAccount(() => {
      sequence++;
      setMember(null);
      void refresh();
    });
    return () => {
      active = false;
      sequence++;
      clearTimeout(timer);
      foreground.remove();
      account?.unsubscribe();
    };
  }, [enabled, revision]));
  return enabled ? member : null;
}
