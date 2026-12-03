import type { Language } from "./content";

// The words around the Advent readings. Spanish and Russian are ready for
// when their readings are written.
const words = {
  advent: ["Advent", "Advento", "Adviento", "Адвент"],
  beforeChristmas: ["Before Christmas", "Antes do Natal", "Antes de Navidad", "Перед Рождеством"],
  day: ["Day {n}", "Dia {n}", "Día {n}", "День {n}"],
  dayOf: ["Day {n} of 25", "Dia {n} de 25", "Día {n} de 25", "День {n} из 25"],
  read: ["Read today's word", "Ler a palavra de hoje", "Leer la palabra de hoy", "Прочитать слово дня"],
  question: ["A question for today", "Uma pergunta para hoje", "Una pregunta para hoy", "Вопрос на сегодня"],
  write: ["Write to God about this", "Escrever a Deus sobre isso", "Escribirle a Dios sobre esto", "Написать Богу об этом"],
  prayer: ["A prayer", "Uma oração", "Una oración", "Молитва"],
  // The row lists every opened day, including the one being read and today.
  earlier: ["Days so far", "Dias até hoje", "Días hasta hoy", "Уже открытые дни"],
  christmasJan7: ["Christmas · 7 January", "Natal · 7 de janeiro", "Navidad · 7 de enero", "Рождество Христово · 7 января"],
  christmasDay: ["Christmas Day", "Dia de Natal", "Día de Navidad", "7 января"],
  christmasGreeting: ["Merry Christmas! Christ is born.", "Feliz Natal! Cristo nasceu.", "¡Feliz Navidad! Cristo ha nacido.", "С Рождеством Христовым!"],
  christmasQuestion: [
    "What would you like to thank God for today?",
    "Pelo que você quer agradecer a Deus hoje?",
    "¿Por qué quieres darle gracias a Dios hoy?",
    "За что вам хочется поблагодарить Бога сегодня?",
  ],
  christmasTomorrow: ["Christmas is tomorrow", "O Natal é amanhã", "Mañana es Navidad", "Рождество уже завтра"],
  newYear: ["A new year", "Ano novo", "Año nuevo", "1 января"],
  newYearBlessing: [
    "Happy New Year! God goes with you.",
    "Feliz Ano Novo! Deus vai com você.",
    "¡Feliz Año Nuevo! Dios va contigo.",
    "С Новым годом! Господь рядом с вами.",
  ],
  newYearQuestion: [
    "What are you hoping for this year?",
    "O que você espera deste ano?",
    "¿Qué esperas de este año?",
    "На что вы надеетесь в новом году?",
  ],
  epiphany: ["Epiphany · 6 January", "Dia de Reis · 6 de janeiro", "Día de Reyes · 6 de enero", "Богоявление · 6 января"],
  epiphanyTitle: [
    "The wise men followed the star to Jesus",
    "Os Magos seguiram a estrela até Jesus",
    "¡Feliz Día de Reyes! Los Magos siguieron la estrella.",
    "Волхвы пришли поклониться Христу",
  ],
  epiphanyQuestion: [
    "What gift would you like to bring to Jesus this year?",
    "Que presente você gostaria de levar a Jesus neste ano?",
    "¿Qué regalo te gustaría llevarle a Jesús este año?",
    "Что вы хотели бы принести Христу в этом году?",
  ],
  unavailable: [
    "This day's reading is not open yet.",
    "A leitura deste dia ainda não está disponível.",
    "La lectura de este día aún no está disponible.",
    "Чтение этого дня пока недоступно.",
  ],
} satisfies Record<string, [string, string, string, string]>;
const order: Record<Language, number> = { en: 0, pt: 1, es: 2, ru: 3 };
export function adventCopy(language: Language, key: keyof typeof words) {
  return words[key][order[language] ?? 0];
}

/** "12 days to Christmas", with Russian's three plural forms. */
export function daysToChristmas(language: Language, days: number) {
  if (days === 1) return adventCopy(language, "christmasTomorrow");
  if (language === "pt") return `Faltam ${days} dias para o Natal`;
  if (language === "es") return `Faltan ${days} días para Navidad`;
  if (language === "ru") {
    const tens = days % 100;
    const ones = days % 10;
    const word =
      tens >= 11 && tens <= 14 ? "дней" : ones === 1 ? "день" : ones >= 2 && ones <= 4 ? "дня" : "дней";
    return `До Рождества ${days} ${word}`;
  }
  return `${days} days to Christmas`;
}
