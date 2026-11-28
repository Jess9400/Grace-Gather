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
  // Abuse and domestic violence (the journal's "harm" theme).
  harmAsk: L(
    "If you are not safe at home, you can talk to someone in confidence.",
    "Se você não está em segurança em casa, pode conversar com alguém em sigilo.",
    "Si no estás a salvo en casa, puedes hablar con alguien de forma confidencial.",
    "Если дома вам небезопасно, можно анонимно поговорить со специалистом.",
  ),
  harmUnitedStates: L(
    "National Domestic Violence Hotline: call 1-800-799-7233 or text START to 88788, free and open 24 hours. In immediate danger, call 911.",
    "Linha Nacional contra a Violência Doméstica (EUA): ligue 1-800-799-7233 ou envie START por SMS para 88788, de graça e 24 horas. Em perigo imediato, ligue 911.",
    "Línea Nacional contra la Violencia Doméstica (EE. UU.): llama al 1-800-799-7233 o envía START por SMS al 88788, gratis las 24 horas. En peligro inmediato, llama al 911.",
    "Национальная горячая линия по домашнему насилию (США): позвоните 1-800-799-7233 или отправьте START на 88788, бесплатно и круглосуточно. При непосредственной опасности звоните 911.",
  ),
  harmBrazil: L(
    "In Brazil, call 180 (Central de Atendimento à Mulher), free and open 24 hours. In immediate danger, call 190.",
    "Ligue 180, a Central de Atendimento à Mulher, de graça e 24 horas por dia. Em perigo imediato, ligue 190.",
    "En Brasil, llama al 180 (Central de Atendimento à Mulher), gratis las 24 horas. En peligro inmediato, llama al 190.",
    "В Бразилии звоните 180 (Central de Atendimento à Mulher), бесплатно и круглосуточно. При непосредственной опасности звоните 190.",
  ),
  harmAnywhere: L(
    "findahelpline.com lists free, confidential helplines for abuse in your country. In immediate danger, call your local emergency number.",
    "O site findahelpline.com mostra linhas de apoio gratuitas e sigilosas contra a violência no seu país. Em perigo imediato, ligue para o número de emergência local.",
    "findahelpline.com muestra líneas de ayuda gratuitas y confidenciales contra el maltrato en tu país. En peligro inmediato, llama al número de emergencias local.",
    "На findahelpline.com есть бесплатные анонимные линии помощи при насилии в вашей стране. При непосредственной опасности звоните в местную экстренную службу.",
  ),
  harmPrivacy: L(
    "If someone else might read this phone, you can delete this entry from your saved entries.",
    "Se outra pessoa puder ler este celular, você pode apagar esta escrita na lista das suas escritas salvas.",
    "Si otra persona puede leer este teléfono, puedes borrar esta entrada desde tu lista de entradas guardadas.",
    "Если кто-то другой может прочитать этот телефон, эту запись можно удалить из списка сохранённых записей.",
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

// Where someone being hurt at home can reach a person in confidence.
export function abuseLine(profile: Place): {
  text: string;
  url: string;
  numbers: { call: string; text?: string } | null;
} {
  const lang = profile.language;
  if (profile.country === "US")
    return {
      text: helpCopy(lang, "harmUnitedStates"),
      url: "https://www.thehotline.org",
      numbers: { call: "1-800-799-7233", text: "88788" },
    };
  if (inBrazil(profile))
    return {
      text: helpCopy(lang, "harmBrazil"),
      url: "https://www.gov.br/mulheres/pt-br/ligue180",
      numbers: { call: "180" },
    };
  return {
    text: helpCopy(lang, "harmAnywhere"),
    url: "https://findahelpline.com",
    numbers: null,
  };
}
