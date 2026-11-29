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
