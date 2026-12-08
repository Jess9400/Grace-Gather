import type { Language } from "./content";

// A name others see needs at least three letters. A name may still be left
// empty (the person then appears as "Friend"); what is not accepted is one
// or two letters.
export const MIN_NAME = 3;

const length = (name: string) => [...name.trim()].length;

/** True for a name that was typed but is too short to keep. */
export function nameTooShort(name: string) {
  const n = length(name);
  return n > 0 && n < MIN_NAME;
}

/** The name as others should see it, or "" when there is none long enough. */
export function usableName(name: string, most = 40) {
  return length(name) >= MIN_NAME ? name.trim().slice(0, most) : "";
}

export const NAME_HINT: Record<Language, string> = {
  en: "A name needs at least 3 letters.",
  pt: "O nome precisa ter pelo menos 3 letras.",
  es: "El nombre necesita al menos 3 letras.",
  ru: "В имени должно быть не меньше 3 букв.",
};
