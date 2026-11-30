import type { Language } from "./content";
import { adventDays, adventText, adventApproved, localDate } from "./advent";

// The evening reminder: one gentle line at a time the person chooses, never
// "come back to the app". During Advent (once approved) it carries that day's
// title and question; otherwise one of a few invitations that change each
// day. Local notifications are fixed when scheduled, so the next two weeks
// are planned ahead and planned again whenever the app opens.

export type ReminderTime = { hour: number; minute: number };
export const DEFAULT_TIME: ReminderTime = { hour: 20, minute: 0 };
export const REMINDER_DAYS = 14;
export const REMINDER_PREFIX = "away-evening-";

const lines: Record<Language, string[]> = {
  en: [
    "A quiet moment before sleep: what would you like to tell God tonight?",
    "Your page is open. One line to God is enough.",
    "Take a breath. God is near. Would you like to write a few words?",
    "End the day gently: one thing you are grateful for, one thing you are carrying.",
    "A light is on for you. Come in for a minute.",
    "Whatever today was, you can bring it to God.",
    "A short word is waiting for you tonight.",
  ],
  pt: [
    "Um momento tranquilo antes de dormir: o que você gostaria de dizer a Deus hoje?",
    "A sua página está aberta. Uma linha para Deus já basta.",
    "Respire fundo. Deus está perto. Que tal escrever algumas palavras?",
    "Termine o dia com calma: uma coisa pela qual você agradece, uma coisa que você carrega.",
    "Há uma luz acesa para você. Entre por um minuto.",
    "Seja como for o dia de hoje, você pode levá-lo a Deus.",
    "Uma palavra curta espera por você hoje à noite.",
  ],
  es: [
    "Un momento tranquilo antes de dormir: ¿qué te gustaría decirle a Dios esta noche?",
    "Tu página está abierta. Una línea para Dios es suficiente.",
    "Respira hondo. Dios está cerca. ¿Quieres escribir unas palabras?",
    "Termina el día con calma: algo que agradeces, algo que llevas contigo.",
    "Hay una luz encendida para ti. Entra un minuto.",
    "Como haya sido hoy, puedes llevárselo a Dios.",
    "Una palabra breve te espera esta noche.",
  ],
  ru: [
    "Тихая минута перед сном: что бы вы хотели сказать Богу сегодня?",
    "Ваша страница открыта. Одной строки для Бога достаточно.",
    "Сделайте вдох. Бог рядом. Может быть, напишете несколько слов?",
    "Завершите день спокойно: за что вы благодарны и что несёте в сердце.",
    "Для вас горит свет. Зайдите на минуту.",
    "Каким бы ни был сегодняшний день, его можно принести Богу.",
    "Сегодня вечером вас ждёт короткое слово.",
  ],
};
const adventLabel: Record<Language, string> = {
  en: "Advent · Day {n}",
  pt: "Advento · Dia {n}",
  es: "Adviento · Día {n}",
  // Most Russian readers keep the Nativity Fast, not "Advent".
  ru: "Перед Рождеством · День {n}",
};

export type PlannedReminder = {
  id: string;
  at: Date;
  title: string;
  body: string;
  data: { screen: "evening"; advent?: string };
};

/** The next REMINDER_DAYS evenings, starting tonight if the time is still ahead. */
export function eveningPlan(
  language: Language,
  time: ReminderTime,
  now = new Date(),
  approved = adventApproved(),
): PlannedReminder[] {
  const plan: PlannedReminder[] = [];
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate(), time.hour, time.minute);
  if (first <= now) first.setDate(first.getDate() + 1);
  const words = lines[language] ?? lines.en;
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const at = new Date(first.getFullYear(), first.getMonth(), first.getDate() + i, time.hour, time.minute);
    const date = localDate(at);
    const index = approved ? adventDays.findIndex((d) => d.date === date) : -1;
    const day = index >= 0 ? adventDays[index] : null;
    const written = day && day[language];
    const dayOfYear = Math.floor((at.getTime() - new Date(at.getFullYear(), 0, 0).getTime()) / 86400000);
    plan.push(
      written
        ? {
            id: REMINDER_PREFIX + date,
            at,
            title: `${adventLabel[language].replace("{n}", String(index + 1))}: ${adventText(day, language).title}`,
            body: adventText(day, language).question,
            data: { screen: "evening", advent: date },
          }
        : {
            id: REMINDER_PREFIX + date,
            at,
            title: "Grace & Gather",
            body: words[dayOfYear % words.length],
            data: { screen: "evening" },
          },
    );
  }
  return plan;
}

/** "20:00" ↔ { hour: 20, minute: 0 }; anything else is the default. */
export function parseTime(value: string | null | undefined): ReminderTime {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value ?? "");
  const hour = match ? Number(match[1]) : NaN, minute = match ? Number(match[2]) : NaN;
  return hour >= 0 && hour < 24 && minute >= 0 && minute < 60 ? { hour, minute } : DEFAULT_TIME;
}
export function formatTime(time: ReminderTime) {
  return `${time.hour}:${String(time.minute).padStart(2, "0")}`;
}
