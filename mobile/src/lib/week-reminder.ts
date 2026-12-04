import type { Language } from "./content";
import { weekCopy } from "./week-copy";
import { weekLanguage, weekTopic, type WeekMine } from "./week-together";

// Morning notifications for a one-week group, planned on the phone:
// - while the group is waiting with enough people: one on its Monday,
//   "Your group opens today", at 9 or, further east where the group is not
//   open yet at 9, a few minutes after it opens (midnight UTC);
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
  data: { screen: "week" };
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
    if (at > now) plan.push({ id: WEEK_REMINDER_PREFIX + stamp(at), at, title, body, data: { screen: "week" } });
  };
  if (mine.status === "forming") {
    if (mine.count >= 4) {
      const [y, m, d] = mine.startsOn.split("-").map(Number);
      const opens = new Date(Date.UTC(y, m - 1, d, 0, 10));
      const nine = morning(mine.startsOn, 0);
      add(opens > nine ? opens : nine, topic.title, weekCopy(lang, "opensToday"));
    }
    return plan;
  }
  if (mine.week > 1) {
    add(morning(mine.startsOn, 0), topic.title, weekCopy(lang, "openWeek"));
    return plan;
  }
  topic.days.forEach((day, i) =>
    add(morning(mine.startsOn, i), `${topic.title} · ${weekCopy(lang, "day", { n: i + 1 })}`, day.question),
  );
  return plan;
}
