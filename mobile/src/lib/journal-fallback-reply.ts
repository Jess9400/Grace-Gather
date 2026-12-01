import type { Language, Mood } from "./content";

// When no personal paragraph arrives for a journal entry (AI replies off, the
// day's reply used, no connection, or a language without personal replies
// yet), the reply still opens with a few warm words for the feeling, so the
// page is never only a verse. Written by people; Jess and Taya, adjust freely.
const lines: Record<Mood, Record<Language, string>> = {
  grateful: {
    en: "There is something good in what you wrote today. Hold on to it a little longer.",
    pt: "Tem algo bom no que você escreveu hoje. Guarde isso com você um pouco mais.",
    es: "Hay algo bueno en lo que escribiste hoy. Guárdalo contigo un poco más.",
    ru: "В том, что вы написали сегодня, есть что-то доброе. Побудьте с этим чуть дольше.",
  },
  peaceful: {
    en: "Let this quiet stay with you for a while. There is no need to hurry out of it.",
    pt: "Deixe essa calma ficar mais um pouco. Não precisa ter pressa de sair dela.",
    es: "Deja que esta calma se quede un rato. No hace falta salir de ella con prisa.",
    ru: "Пусть эта тишина побудет с вами. Не нужно спешить из неё уходить.",
  },
  hopeful: {
    en: "Hope like this is worth keeping close. Carry it gently into tomorrow.",
    pt: "Uma esperança assim vale a pena guardar. Leve-a com cuidado para amanhã.",
    es: "Una esperanza así vale la pena cuidarla. Llévala con cuidado a mañana.",
    ru: "Такую надежду стоит беречь. Возьмите её с собой в завтрашний день.",
  },
  anxious: {
    en: "You don't have to solve all of this tonight. Hand God one worry at a time.",
    pt: "Você não precisa resolver tudo hoje à noite. Entregue a Deus uma preocupação de cada vez.",
    es: "No tienes que resolverlo todo esta noche. Entrégale a Dios una preocupación a la vez.",
    ru: "Не нужно решать всё сегодня вечером. Отдавайте Богу по одной тревоге за раз.",
  },
  lonely: {
    en: "Feeling unseen is hard. Writing it down is already a way of reaching out.",
    pt: "É difícil se sentir invisível. Escrever sobre isso já é uma forma de se abrir.",
    es: "Es difícil sentirse invisible. Escribirlo ya es una forma de abrirte.",
    ru: "Тяжело, когда тебя не замечают. Написать об этом уже значит сделать шаг навстречу.",
  },
  sad: {
    en: "A heavy day is allowed to be heavy. You don't have to make sense of this one right now.",
    pt: "Um dia pesado pode ser pesado. Você não precisa entender este agora.",
    es: "Un día pesado puede ser pesado. No necesitas entender este ahora mismo.",
    ru: "Тяжёлому дню можно быть тяжёлым. Не обязательно понимать его прямо сейчас.",
  },
  overwhelmed: {
    en: "That is a lot to hold at once. Put one thing down tonight; the rest can wait.",
    pt: "É muita coisa ao mesmo tempo. Deixe uma delas de lado hoje; o resto pode esperar.",
    es: "Es mucho a la vez. Deja una cosa a un lado esta noche; lo demás puede esperar.",
    ru: "Это очень много сразу. Отложите сегодня что-то одно, остальное подождёт.",
  },
  hopeless: {
    en: "When hope runs thin, simply coming here still counts. Stay a little while.",
    pt: "Quando a esperança está fraca, estar aqui já conta. Fique um pouco.",
    es: "Cuando la esperanza se agota, estar aquí ya cuenta. Quédate un rato.",
    ru: "Когда надежды почти не осталось, то, что вы пришли сюда, уже важно. Побудьте здесь немного.",
  },
  unsure: {
    en: "You don't need the right words for this. Bringing it here is enough for today.",
    pt: "Você não precisa das palavras certas. Trazer isso até aqui já basta por hoje.",
    es: "No necesitas las palabras correctas. Traerlo aquí es suficiente por hoy.",
    ru: "Не нужно подбирать правильные слова. На сегодня достаточно того, что вы принесли это сюда.",
  },
};

/**
 * A few warm words for the entry's feeling. None for someone being hurt: that
 * reply has its own words and a helpline, and a general line would not fit.
 */
export function fallbackReply(
  language: Language,
  mood: Mood | undefined,
  themeId: string | undefined,
): string | undefined {
  if (themeId === "harm") return undefined;
  return (lines[mood ?? "unsure"] ?? lines.unsure)[language] ?? lines.unsure.en;
}

export const FALLBACK_REPLIES = lines;
