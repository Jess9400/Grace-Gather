import type { Language } from "./content";

// Everyone has a name of at least three letters. It is asked for before
// onboarding can finish and whenever the profile is saved, and nothing is
// posted for others under a placeholder like "Friend".
export const MIN_NAME = 3;

const length = (name: string) => [...name.trim()].length;

/** True for a name that cannot be kept: missing, or one or two letters. */
export function nameTooShort(name: string) {
  return length(name) < MIN_NAME;
}

/** The name as others should see it, or "" when there is none long enough. */
export function usableName(name: string, most = 40) {
  return length(name) >= MIN_NAME ? name.trim().slice(0, most) : "";
}

export const NAME_HINT: Record<Language, string> = {
  en: "Add your name, at least 3 letters.",
  pt: "Adicione seu nome, com pelo menos 3 letras.",
  es: "Añade tu nombre, con al menos 3 letras.",
  ru: "Укажите имя, не меньше 3 букв.",
};

/** Shown when someone without a usable name tries to post. */
export const NAME_NEEDED: Record<Language, string> = {
  en: "Add your name in your profile (at least 3 letters) to post here.",
  pt: "Adicione seu nome no perfil (pelo menos 3 letras) para publicar aqui.",
  es: "Añade tu nombre en tu perfil (al menos 3 letras) para publicar aquí.",
  ru: "Укажите имя в профиле (не меньше 3 букв), чтобы писать здесь.",
};

/** The button under that message; it opens the profile settings. */
export const NAME_ADD: Record<Language, string> = {
  en: "Add my name",
  pt: "Adicionar meu nome",
  es: "Añadir mi nombre",
  ru: "Указать имя",
};

export function isNameNeeded(message?: string | null) {
  return !!message && Object.values(NAME_NEEDED).includes(message);
}
