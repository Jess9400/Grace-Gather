import { useCallback, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { useApp } from "../lib/state";
import AdventCard, { seasonLineShown } from "./AdventCard";
import WeekHomeLine, { weekLineShown } from "./WeekHomeLine";
import { refreshWeekMornings } from "../lib/notifications";
import { weekMorningPlan } from "../lib/week-reminder";
import { weekLanguage, weekStateFor, type WeekState } from "../lib/week-together";

// What Home shows above its prompt today: the season line (Advent and the
// Christmas season) and the line for "A week together". Home's card has a
// fixed height, so when both apply they share one box as two short rows and
// take no more room than one line does alone.
export default function HomeToday({ onOpen }: { onOpen?: () => void }) {
  const { profile } = useApp();
  const lang = weekLanguage(profile.language);
  const [week, setWeek] = useState<WeekState | null>(null);
  useFocusEffect(
    useCallback(() => {
      if (!lang) return;
      let active = true;
      // Up to a minute old is fine here; the group screens always ask afresh.
      void weekStateFor(lang, 60000)
        .then((next) => {
          if (!active) return;
          setWeek(next);
          void refreshWeekMornings(weekMorningPlan(next.mine, profile.language)).catch(() => {});
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [lang, profile.language]),
  );
  const season = seasonLineShown(profile);
  const group = week && weekLineShown(week, profile.language) ? week : null;
  if (season && group)
    return (
      <View style={s.box}>
        <AdventCard slim onOpen={onOpen} />
        <View style={s.divider} />
        <WeekHomeLine slim state={group} onOpen={onOpen} />
      </View>
    );
  return (
    <>
      <AdventCard onOpen={onOpen} />
      {group && <WeekHomeLine state={group} onOpen={onOpen} />}
    </>
  );
}
const s = StyleSheet.create({
  box: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#C9A45C66",
    backgroundColor: "#FFF8E914",
    paddingVertical: 4,
  },
  divider: { height: 1, backgroundColor: "#C9A45C33", marginHorizontal: 12 },
});
