import type { Language } from "./content";
import { pluralForm } from "./plural";

// A free trial as the App Store offers it: 3 days, 1 week, 1 month…
export type TrialUnit = "day" | "week" | "month" | "year";
export type Trial = { count: number; unit: TrialUnit };

// The units RevenueCat reports for an introductory period.
const units: Record<string, TrialUnit> = {
  DAY: "day",
  WEEK: "week",
  MONTH: "month",
  YEAR: "year",
};
/** A free introductory period, or null when the offer is not a free trial. */
export function freeTrial(
  intro: { price: number; periodUnit: string; periodNumberOfUnits: number } | null | undefined,
): Trial | null {
  const unit = intro && units[intro.periodUnit];
  return intro && intro.price === 0 && unit && intro.periodNumberOfUnits > 0
    ? { count: intro.periodNumberOfUnits, unit }
    : null;
}

const forms: Record<Language, Record<TrialUnit, string[]>> = {
  en: { day: ["day", "days"], week: ["week", "weeks"], month: ["month", "months"], year: ["year", "years"] },
  pt: { day: ["dia", "dias"], week: ["semana", "semanas"], month: ["mês", "meses"], year: ["ano", "anos"] },
  es: { day: ["día", "días"], week: ["semana", "semanas"], month: ["mes", "meses"], year: ["año", "años"] },
  ru: {
    day: ["день", "дня", "дней"],
    week: ["неделя", "недели", "недель"],
    month: ["месяц", "месяца", "месяцев"],
    year: ["год", "года", "лет"],
  },
};
/** "7 days", "1 week", "3 meses", "2 недели". */
export function trialPeriod(language: Language, trial: Trial) {
  const words = forms[language] ?? forms.en;
  return `${trial.count} ${pluralForm(language, trial.count, words[trial.unit])}`;
}

/** The purchase button for a free trial of any length. */
export function trialButton(language: Language, trial: Trial) {
  const period = trialPeriod(language, trial);
  switch (language) {
    case "pt":
      return `Começar ${period} grátis`;
    case "es":
      return `Empezar ${period} gratis`;
    case "ru":
      return `Начать бесплатный период: ${period}`;
    default:
      // "Start 7-day free trial", "Start 1-month free trial".
      return `Start ${trial.count}-${forms.en[trial.unit][0]} free trial`;
  }
}

/** What Apple requires before purchase: how long it is free, then the price. */
export function trialTerms(
  language: Language,
  trial: Trial,
  price: string,
  unit: string,
) {
  const period = trialPeriod(language, trial);
  switch (language) {
    case "pt":
      return `${period} grátis, depois ${price} ${unit}.`;
    case "es":
      return `${period} gratis, después ${price} ${unit}.`;
    case "ru":
      return `Бесплатно ${period}, затем ${price} ${unit}.`;
    default:
      return `Free for ${period}, then ${price} ${unit}.`;
  }
}


/** Only a single paid first-year offer; never advertise a monthly/repeating discount as a year. */
export function annualIntroOffer(intro: { price: number; priceString: string; cycles: number; periodUnit: string; periodNumberOfUnits: number } | null | undefined, regular: number) {
  const oneYear = intro && (intro.periodUnit === "YEAR" && intro.periodNumberOfUnits === 1 || intro.periodUnit === "MONTH" && intro.periodNumberOfUnits === 12);
  if (!intro || !oneYear || intro.cycles !== 1 || !Number.isFinite(regular) || !Number.isFinite(intro.price) || intro.price <= 0 || intro.price >= regular || !intro.priceString) return null;
  const discountPercent = Math.floor((1 - intro.price / regular) * 100 + 1e-8);
  return discountPercent > 0 ? { price: intro.priceString, discountPercent } : null;
}

export function annualIntroLabel(language: Language, percent: number) {
  switch (language) {
    case "pt": return `${percent}% de desconto no primeiro ano`;
    case "es": return `${percent}% de descuento el primer año`;
    case "ru": return `Скидка ${percent}% на первый год`;
    default: return `${percent}% off your first year`;
  }
}

export function annualIntroTerms(language: Language, first: string, renewal: string) {
  switch (language) {
    case "pt": return `${first} pelo primeiro ano. Depois, ${renewal} por ano.`;
    case "es": return `${first} el primer año. Después, ${renewal} al año.`;
    case "ru": return `${first} за первый год. Затем ${renewal} в год.`;
    default: return `${first} for the first year. Then ${renewal} per year.`;
  }
}
