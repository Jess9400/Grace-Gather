import type { Language } from "./content";
/** Always show the actual local date and clock time, without a ticking timer. */
export function notificationTime(
  value: string | undefined,
  language: Language,
) {
  if (!value || !Number.isFinite(Date.parse(value))) return "";
  return new Date(value).toLocaleString(language, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
