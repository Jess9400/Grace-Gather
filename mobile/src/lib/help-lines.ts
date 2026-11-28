import type { Language, Profile } from "./content";

// Where to find a person to talk to right now. Brazil has CVV (188, free,
// 24 hours). The United States and Canada have 988 (call or text, free,
// 24 hours). Everywhere else, findahelpline.com lists free helplines by
// country, which is safer than guessing numbers for every place.
// The country is the one chosen in the profile, or else the phone's region.
const L = (en: string, pt: string, es: string, ru: string) => ({
  en,
  pt,
  es,
  ru,
});
const words = {
  ask: L(
    "In danger or thinking about hurting yourself?",
    "Em perigo ou pensando em se machucar?",
    "¿En peligro o pensando en hacerte daño?",
    "Вам угрожает опасность или вы думаете о том, чтобы причинить себе вред?",
  ),
  brazil: L(
    "Call CVV on 188, free and open 24 hours, or chat at cvv.org.br.",
    "Ligue 188 para o CVV, de graça e 24 horas por dia, ou converse pelo chat em cvv.org.br.",
    "Llama al CVV al 188, gratis las 24 horas, o chatea en cvv.org.br.",
    "Позвоните в CVV по номеру 188 (бесплатно, круглосуточно) или напишите в чат на cvv.org.br.",
  ),
  lifeline: L(
    "Call or text 988, free and open 24 hours.",
    "Ligue ou envie uma mensagem de texto para 988, de graça e 24 horas por dia.",
    "Llama o envía un mensaje de texto al 988, gratis las 24 horas.",
    "Позвоните или напишите SMS на номер 988 (бесплатно, круглосуточно).",
  ),
  call: L("Call", "Ligar", "Llamar", "Позвонить"),
  text: L("Text", "Mensagem", "Mensaje", "SMS"),
  outsideBrazil: L(
    "Outside Brazil, findahelpline.com lists free helplines in your country.",
    "Fora do Brasil, o site findahelpline.com mostra linhas de apoio gratuitas no seu país.",
    "Fuera de Brasil, findahelpline.com muestra líneas de ayuda gratuitas en tu país.",
    "За пределами Бразилии бесплатные линии помощи в вашей стране можно найти на findahelpline.com.",
  ),
  anywhere: L(
    "Find a free helpline in your country at findahelpline.com, or call your local emergency number.",
    "Encontre uma linha de apoio gratuita no seu país em findahelpline.com, ou ligue para o número de emergência local.",
    "Encuentra una línea de ayuda gratuita en tu país en findahelpline.com, o llama al número de emergencias local.",
    "Найдите бесплатную линию помощи в вашей стране на findahelpline.com или позвоните в местную экстренную службу.",
  ),
  gentle: L(
    "If this heaviness stays with you, you don’t have to carry it alone. Talking with someone can help.",
    "Se você continua passando por um momento difícil, conversar com alguém pode ajudar.",
    "Si este peso sigue contigo, no tienes que cargarlo solo. Hablar con alguien puede ayudar.",
    "Если эта тяжесть не уходит, не нужно нести её в одиночку. Может помочь разговор с кем-нибудь.",
  ),
};
export function helpCopy(language: Language, key: keyof typeof words) {
  return words[key][language];
}

type Place = Pick<Profile, "language" | "country">;

// The country chosen in the profile wins; most people leave it empty, so the
// phone's region (from the device settings, never from location) fills in.
export function withRegion<T extends Place>(profile: T, region?: string | null): T {
  return profile.country
    ? profile
    : { ...profile, country: (region ?? "").toUpperCase() };
}

export function inBrazil(profile: Place) {
  return profile.country === "BR";
}

// 988 answers calls and texts in both countries.
export function hasLifeline(profile: Place) {
  return profile.country === "US" || profile.country === "CA";
}

export function helplineText(profile: Place) {
  const lang = profile.language;
  if (inBrazil(profile))
    return `${helpCopy(lang, "brazil")} ${helpCopy(lang, "outsideBrazil")}`;
  if (hasLifeline(profile)) return helpCopy(lang, "lifeline");
  return helpCopy(lang, "anywhere");
}

export function helplineUrl(profile: Place) {
  if (inBrazil(profile)) return "https://cvv.org.br";
  if (profile.country === "US") return "https://988lifeline.org";
  if (profile.country === "CA") return "https://988.ca";
  return "https://findahelpline.com";
}

// Numbers a person can reach with one tap, where we know them for certain.
export function helplineNumbers(profile: Place): { call: string; text?: string } | null {
  if (hasLifeline(profile)) return { call: "988", text: "988" };
  if (inBrazil(profile)) return { call: "188" };
  return null;
}
