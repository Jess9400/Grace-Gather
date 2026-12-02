import type { Language } from "./content";

const messages = {
  en: {
    large:
      "This recording exceeds 5 MB. Record a shorter message; the maximum is 5 minutes.",
    empty: "The recording is empty or incomplete. Please record it again.",
    format:
      "We couldn’t read this recording. Please record it again. Your draft is still here.",
  },
  pt: {
    large:
      "Esta gravação ultrapassa 5 MB. Grave uma mensagem mais curta; o limite é de 5 minutos.",
    empty: "A gravação está vazia ou incompleta. Grave novamente.",
    format:
      "Não foi possível ler esta gravação. Grave novamente. Seu rascunho continua aqui.",
  },
  es: {
    large:
      "Esta grabación supera los 5 MB. Graba un mensaje más corto; el límite es de 5 minutos.",
    empty: "La grabación está vacía o incompleta. Vuelve a grabarla.",
    format:
      "No pudimos leer esta grabación. Vuelve a grabarla. Tu borrador sigue aquí.",
  },
  ru: {
    large:
      "Запись превышает 5 МБ. Запишите сообщение короче; максимум — 5 минут.",
    empty: "Запись пуста или не завершена. Запишите её ещё раз.",
    format:
      "Не удалось прочитать запись. Запишите её ещё раз. Черновик сохранён.",
  },
};
export function confessionAudioMessage(language: Language, code: string) {
  const c = messages[language];
  if (code === "audio_too_large" || code === "too_large") return c.large;
  if (code === "audio_empty") return c.empty;
  if (code === "invalid_audio") return c.format;
  return null;
}
