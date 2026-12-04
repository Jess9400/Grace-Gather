import type { Language } from "./content";

const copy = {
  en: {
    sharedWith: "{names} will see this note",
    onlyYou: "Only you will see this note",
    partners: "Your reading partners",
    onThisReading: "Notes on this reading",
    readingPartners: "Reading partners",
    readWithFriend: "Read this plan with a friend",
    error: "Could not update sharing. Try again.",
    and: " and ",
  },
  pt: {
    sharedWith: "Compartilhada com {names}",
    onlyYou: "Só você vê esta anotação",
    partners: "quem lê com você",
    onThisReading: "Anotações desta leitura",
    readingPartners: "Quem lê comigo",
    readWithFriend: "Ler este plano com um amigo",
    error: "Não foi possível atualizar o compartilhamento. Tente de novo.",
    and: " e ",
  },
  es: {
    sharedWith: "Compartida con {names}",
    onlyYou: "Solo tú ves esta nota",
    partners: "quienes leen contigo",
    onThisReading: "Notas de esta lectura",
    readingPartners: "Mis compañeros de lectura",
    readWithFriend: "Leer este plan con un amigo",
    error: "No se pudo actualizar lo compartido. Inténtalo de nuevo.",
    and: " y ",
  },
  ru: {
    sharedWith: "Кто видит заметку: {names}",
    onlyYou: "Заметку видите только вы",
    partners: "ваши партнёры по чтению",
    onThisReading: "Заметки к этому чтению",
    readingPartners: "Партнёры по чтению",
    readWithFriend: "Читать этот план с другом",
    error: "Не удалось изменить доступ. Попробуйте ещё раз.",
    and: " и ",
  },
} as const;

export function planNotesCopy(language: Language) {
  return copy[language] ?? copy.en;
}

// "Jessica", "Jessica and Jay", "Jessica, Jay and Anna". Written by hand:
// the phone's JavaScript engine has no list formatter.
export function readerNames(names: string[], language: Language) {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (unique.length < 2) return unique[0] ?? "";
  const and = planNotesCopy(language).and;
  return `${unique.slice(0, -1).join(", ")}${and}${unique.at(-1)}`;
}
