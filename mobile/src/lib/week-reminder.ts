import type { Language } from "./content";
import { weekCopy } from "./week-copy";
import { weekGroups, weekLanguage, weekRoomParams, weekTopic, type WeekMine, type WeekState } from "./week-together";

// Morning notifications for a one-week group, planned on the phone:
// - while the group is waiting: nothing (it opens when four people are in);
// - while it is open: each remaining day's question at 9 in the morning,
//   by the person's own clock.
// Nothing is planned for a finished group, or in a language without questions.
export const WEEK_REMINDER_PREFIX = "week-morning-";
const HOUR = 9;

export type WeekReminder = {
  id: string;
  at: Date;
  title: string;
  body: string;
  data: { screen: "week"; groupId?: string };
};

function morning(startsOn: string, dayIndex: number) {
  const [y, m, d] = startsOn.split("-").map(Number);
  return new Date(y, m - 1, d + dayIndex, HOUR, 0, 0);
}
const stamp = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export function weekMorningPlan(mine: WeekMine | null, language: Language, now = new Date()): WeekReminder[] {
  const lang = weekLanguage(language);
  if (!mine || !lang || mine.ended) return [];
  const topic = weekTopic(mine.topic, lang);
  if (!topic) return [];
  const plan: WeekReminder[] = [];
  const add = (at: Date, title: string, body: string) => {
    if (at > now) plan.push({
      id: WEEK_REMINDER_PREFIX + stamp(at), at, title, body,
      data: { screen: "week", ...weekRoomParams(mine.id) },
    });
  };
  // A waiting group opens when its fourth member joins, so there is no day to
  // plan for; the mornings begin once it is open.
  if (mine.status === "forming") return plan;
  if (mine.week > 1) {
    add(morning(mine.startsOn, 0), topic.title, weekCopy(lang, "openWeek"));
    return plan;
  }
  topic.days.forEach((day, i) =>
    add(morning(mine.startsOn, i), `${topic.title} · ${weekCopy(lang, "day", { n: i + 1 })}`, day.question),
  );
  return plan;
}

/** Keep the existing one-question-per-morning cadence across all joined rooms. */
export function weekMorningsFor(state: WeekState, language: Language, now = new Date()) {
  const byDay = new Map<string, WeekReminder>();
  for (const group of weekGroups(state)) {
    for (const reminder of weekMorningPlan(group, language, now)) {
      if (!byDay.has(reminder.id)) byDay.set(reminder.id, reminder);
    }
  }
  return [...byDay.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}
