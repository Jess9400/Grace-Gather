import { useLocales } from "expo-localization";
import type { Language, Profile } from "./content";

const supported: Language[] = ["en", "pt", "es", "ru"];

// One of the app's four languages for a phone language code, else English.
export function appLanguage(code?: string | null): Language {
  return supported.includes(code as Language) ? (code as Language) : "en";
}

// Before someone has chosen a language in onboarding, speak the phone's
// language (the intro, sign-in and onboarding's first choice). Afterwards,
// always the language they chose.
export function useFirstLanguage(
  profile: Pick<Profile, "language" | "onboarded">,
): Language {
  const code = useLocales()[0]?.languageCode;
  if (profile.onboarded) return profile.language;
  const web = globalThis.document?.documentElement?.dataset?.guestLanguage;
  return appLanguage(web || code);
}
