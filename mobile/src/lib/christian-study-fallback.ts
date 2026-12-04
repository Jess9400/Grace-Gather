import type { Language, Tradition } from "./content";

const copy = {
  en: {
    catholic:
      "A Catholic-specific study is not available here. Other Christian sources cover this passage.",
    orthodox:
      "An Orthodox-specific study is not available here. Other Christian sources cover this passage.",
    view: "View Christian study references",
    notice:
      "These references may reflect a different tradition. Your Bible and tradition stay the same.",
  },
  pt: {
    catholic:
      "Ainda não há um estudo especificamente católico aqui. Há referências de outras fontes cristãs sobre esta passagem.",
    orthodox:
      "Ainda não há um estudo especificamente ortodoxo aqui. Há referências de outras fontes cristãs sobre esta passagem.",
    view: "Ver referências de estudo cristãs",
    notice:
      "Estas referências podem refletir outra tradição. Sua Bíblia e sua tradição continuam as mesmas.",
  },
  es: {
    catholic:
      "Aquí aún no hay un estudio específicamente católico. Otras fuentes cristianas ofrecen referencias sobre este pasaje.",
    orthodox:
      "Aquí aún no hay un estudio específicamente ortodoxo. Otras fuentes cristianas ofrecen referencias sobre este pasaje.",
    view: "Ver referencias de estudio cristianas",
    notice:
      "Estas referencias pueden reflejar otra tradición. Tu Biblia y tu tradición no cambian.",
  },
  ru: {
    catholic:
      "Католическое толкование здесь пока недоступно. Этот отрывок рассматривается в других христианских источниках.",
    orthodox:
      "Православное толкование здесь пока недоступно. Этот отрывок рассматривается в других христианских источниках.",
    view: "Посмотреть христианские материалы",
    notice:
      "Эти материалы могут отражать другую традицию. Ваша Библия и выбранная традиция не меняются.",
  },
};

/** Availability means a loaded reference matched by the existing passage rules.
 * Do not infer a correspondence, invent coverage, or replace existing studies.
 */
export function christianStudyFallback(
  tradition: Tradition,
  language: Language,
  hasOwnStudy: boolean,
  referencesAvailable: boolean,
) {
  if (tradition === "protestant" || hasOwnStudy || !referencesAvailable)
    return null;
  const c = copy[language];
  return { message: c[tradition], view: c.view, notice: c.notice };
}
