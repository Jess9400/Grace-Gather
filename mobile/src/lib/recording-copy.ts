import type { Language } from "./content";
export const recordingCopy = (language: Language) =>
  ({
    en: {
      ready: "Your voice, in your own time",
      recording: "Recording",
      saved: "Recording ready",
      saving: "Saving your recording…",
      limit: "Up to 5 minutes",
      start: "Start recording",
      stop: "Stop recording",
      remove: "Remove recording",
    },
    pt: {
      ready: "Fale no seu tempo",
      recording: "Gravando",
      saved: "Gravação pronta",
      saving: "Salvando sua gravação…",
      limit: "Até 5 minutos",
      start: "Começar gravação",
      stop: "Parar gravação",
      remove: "Remover gravação",
    },
    es: {
      ready: "Habla a tu ritmo",
      recording: "Grabando",
      saved: "Grabación lista",
      saving: "Guardando tu grabación…",
      limit: "Hasta 5 minutos",
      start: "Iniciar grabación",
      stop: "Detener grabación",
      remove: "Eliminar grabación",
    },
    ru: {
      ready: "Говорите в своём темпе",
      recording: "Запись",
      saved: "Запись готова",
      saving: "Сохранение записи…",
      limit: "До 5 минут",
      start: "Начать запись",
      stop: "Остановить запись",
      remove: "Удалить запись",
    },
  })[language];
export function recordingTime(milliseconds: number) {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${Math.floor(seconds / 60)
    .toString()
    .padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}
