import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import AdventCard from "./AdventCard";
import { refreshWeekMornings } from "../lib/notifications";
import { weekMorningPlan } from "../lib/week-reminder";
import { weekLanguage, weekStateFor } from "../lib/week-together";

export default function HomeToday({ onOpen }: { onOpen?: () => void }) {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  useFocusEffect(
    useCallback(() => {
      if (!lang) return;
      let active = true;
      // Keep opted-in group reminders current when members return to Home.
      void weekStateFor(lang, 60000)
        .then((next) => {
          if (active) return refreshWeekMornings(weekMorningPlan(next.mine, profile.language));
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [lang, profile.language]),
  );
  return <AdventCard onOpen={onOpen} />;
}
