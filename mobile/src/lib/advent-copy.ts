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
  earlier: ["Earlier days", "Dias anteriores", "Días anteriores", "Предыдущие дни"],
  christmasJan7: ["Christmas · 7 January", "Natal · 7 de janeiro", "Navidad · 7 de enero", "Рождество Христово · 7 января"],
  christmasGreeting: ["Christ is born! Glorify Him!", "Cristo nasceu! Glorifiquemo-Lo!", "¡Cristo ha nacido! ¡Glorifiquémosle!", "Христос родился! Славим Его!"],
  christmasQuestion: [
    "What would you like to thank God for this Christmas?",
    "Pelo que você quer agradecer a Deus neste Natal?",
    "¿Por qué quieres darle gracias a Dios en esta Navidad?",
    "За что вы хотите поблагодарить Бога в это Рождество?",
  ],
  christmasTomorrow: ["Christmas is tomorrow", "O Natal é amanhã", "Mañana es Navidad", "Рождество уже завтра"],
  newYear: ["A new year", "Um novo ano", "Un año nuevo", "Новый год"],
  newYearBlessing: [
    "The Lord bless you and keep you",
    "O Senhor te abençoe e te guarde",
    "El Señor te bendiga y te guarde",
    "Да благословит вас Господь и сохранит вас",
  ],
  newYearQuestion: [
    "What would you like to bring to God this year?",
    "O que você quer levar a Deus neste ano?",
    "¿Qué quieres llevarle a Dios este año?",
    "С чем вы хотите прийти к Богу в этом году?",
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
