import type { Language } from "./content";

// A03 is one action, not one instruction for every feeling. Adapted from the
// Theme Map's private-option column (I), rows 9, 14, 20, 28, 31 and 32:
// https://docs.google.com/spreadsheets/d/1cwIdBMhVmPhZwRlxCLi9YPjkJT30DybaZmlgqsl3pSA/edit#gid=229849854
// Each row is [short button, invitation, prompt inside the private action].
type PrayerWords = [string, string, string];
const words: Record<string, Record<Language, PrayerWords>> = {
  doubt: {
    en: [
      "Begin an honest prayer",
      "When God feels far away, you don’t need perfect words. You could start by naming the distance you feel.",
      "Start a prayer with one honest sentence about the distance you feel. You can write it here or pray quietly.",
    ],
    pt: [
      "Começar uma oração sincera",
      "Quando Deus parece distante, você não precisa de palavras perfeitas. Pode começar falando dessa distância.",
      "Comece uma oração com uma frase sincera sobre a distância que sente. Pode escrever aqui ou orar em silêncio.",
    ],
    es: [
      "Comenzar una oración sincera",
      "Cuando Dios parece lejano, no necesitas palabras perfectas. Puedes empezar hablando de esa distancia.",
      "Empieza una oración con una frase sincera sobre la distancia que sientes. Puedes escribirla aquí u orar en silencio.",
    ],
    ru: [
      "Начать искреннюю молитву",
      "Когда Бог кажется далёким, не нужно искать идеальные слова. Можно начать с того, чтобы сказать Ему об этом.",
      "Начните молитву с одной искренней фразы о том, как далеко от Бога вы себя чувствуете. Можно написать её здесь или помолиться в тишине.",
    ],
  },
  anxiety: {
    en: [
      "Bring this worry to prayer",
      "You don’t have to put every worry into words at once. Perhaps start with the one that feels heaviest.",
      "Name one worry in a short prayer. You can write it here or pray quietly.",
    ],
    pt: [
      "Levar esta preocupação à oração",
      "Você não precisa falar de todas as preocupações de uma vez. Pode começar pela que mais incomoda hoje.",
      "Dê nome a uma preocupação em uma oração breve. Pode escrever aqui ou orar em silêncio.",
    ],
    es: [
      "Llevar esta preocupación a la oración",
      "No tienes que poner todas tus preocupaciones en palabras a la vez. Quizá puedas empezar por la que más pesa.",
      "Nombra una preocupación en una oración breve. Puedes escribirla aquí u orar en silencio.",
    ],
    ru: [
      "Доверить тревогу Богу в молитве",
      "Не обязательно сразу находить слова для всех тревог. Можно начать с той, что сейчас тяжелее всего.",
      "Назовите одну тревогу в короткой молитве. Можно написать её здесь или помолиться в тишине.",
    ],
  },
  sadness: {
    en: [
      "Pray with what feels hardest",
      "There is room for sadness in prayer. You could tell God what feels hardest today, without trying to make it sound hopeful.",
      "Take one minute to tell God what feels hardest today. Write a few words here, or pray quietly.",
    ],
    pt: [
      "Orar sobre o que está difícil",
      "Há espaço para a tristeza na oração. Você pode contar a Deus o que está mais difícil hoje, sem tentar parecer esperançoso.",
      "Reserve um minuto para contar a Deus o que está mais difícil hoje. Escreva algumas palavras aqui ou ore em silêncio.",
    ],
    es: [
      "Orar sobre lo que más pesa",
      "Hay lugar para la tristeza en la oración. Puedes contarle a Dios qué cuesta más hoy, sin intentar sonar esperanzado.",
      "Tómate un minuto para contarle a Dios qué cuesta más hoy. Escribe unas palabras aquí u ora en silencio.",
    ],
    ru: [
      "Помолиться о том, что тяжелее всего",
      "В молитве есть место печали. Можно рассказать Богу, что сегодня труднее всего, — как есть, не подбирая обнадёживающих слов.",
      "Уделите минуту, чтобы рассказать Богу, что сегодня труднее всего. Напишите несколько слов или помолитесь в тишине.",
    ],
  },
  illness: {
    en: [
      "Pray for care and strength",
      "Waiting and uncertainty can be hard. You could take a quiet minute to bring this need for care to God.",
      "Name the person who is unwell, yourself or someone else, and what you hope for them today. Write it here or pray quietly.",
    ],
    pt: [
      "Orar por cuidado e força",
      "A espera e a incerteza podem ser difíceis. Você pode reservar um minuto para levar a Deus essa necessidade de cuidado.",
      "Diga o nome de quem está doente, você ou outra pessoa, e o que deseja para hoje. Escreva aqui ou ore em silêncio.",
    ],
    es: [
      "Orar por cuidado y fortaleza",
      "La espera y la incertidumbre pueden ser difíciles. Puedes dedicar un minuto a llevar a Dios esta necesidad de cuidado.",
      "Nombra a quien está enfermo, tú u otra persona, y lo que deseas para hoy. Escríbelo aquí u ora en silencio.",
    ],
    ru: [
      "Попросить Бога о заботе и силах",
      "Ожидание и неизвестность даются тяжело. Можно минуту побыть в тишине и попросить Бога о заботе.",
      "Назовите того, кто болеет (себя или другого человека), и то, о чём вы сегодня просите. Напишите здесь или помолитесь в тишине.",
    ],
  },
  betrayal: {
    en: [
      "Bring this hurt to prayer",
      "You don’t have to rush past what hurt you. You could begin by telling God what felt most painful.",
      "Take one minute to tell God what hurt most. You do not need to resolve it or decide about forgiveness now.",
    ],
    pt: [
      "Levar esta dor à oração",
      "Você não precisa superar a dor às pressas. Pode começar contando a Deus o que mais machucou.",
      "Reserve um minuto para contar a Deus o que mais machucou. Não precisa resolver isso nem decidir sobre o perdão agora.",
    ],
    es: [
      "Llevar este dolor a la oración",
      "No tienes que apresurarte a superar lo que te hirió. Puedes empezar contándole a Dios qué dolió más.",
      "Tómate un minuto para contarle a Dios qué dolió más. No necesitas resolverlo ni decidir sobre el perdón ahora.",
    ],
    ru: [
      "Рассказать Богу об этой боли",
      "Не нужно торопиться оставить боль позади. Можно начать с того, чтобы рассказать Богу, что ранило сильнее всего.",
      "Уделите минуту, чтобы рассказать Богу, что ранило сильнее всего. Сейчас не нужно ничего улаживать или решать, прощать ли.",
    ],
  },
  hopelessness: {
    en: [
      "Pray with how heavy this feels",
      "You don’t need to find a hopeful answer before you pray. You could simply name how heavy today feels.",
      "Take one minute to tell God how heavy this feels. You can write a few words or remain quietly in prayer.",
    ],
    pt: [
      "Conversar com Deus sobre hoje",
      "Você pode conversar com Deus com sinceridade, sem precisar encontrar as palavras certas.",
      "Conte a Deus como você está hoje. Pode escrever algumas palavras ou orar em silêncio.",
    ],
    es: [
      "Orar sobre el peso de hoy",
      "No necesitas encontrar una respuesta esperanzadora antes de orar. Puedes decir sencillamente cuánto pesa el día de hoy.",
      "Tómate un minuto para contarle a Dios cuánto pesa esto. Puedes escribir unas palabras o permanecer en oración silenciosa.",
    ],
    ru: [
      "Рассказать Богу, как вам тяжело",
      "Не нужно находить обнадёживающий ответ, прежде чем молиться. Можно просто сказать, как вам сегодня тяжело.",
      "Уделите минуту, чтобы рассказать Богу, как это тяжело. Можно написать несколько слов или побыть в тихой молитве.",
    ],
  },
  // Someone being hurt, threatened or controlled. Nothing about forgiving or
  // keeping the peace: they did not deserve this, and safety comes first.
  harm: {
    en: [
      "Tell God what happened",
      "What happened to you is not your fault. You could tell God what you are carrying and what you need to feel safe.",
      "Take one minute to tell God what happened and what you need most right now. You can write it here or pray quietly.",
    ],
    pt: [
      "Contar a Deus o que aconteceu",
      "O que aconteceu com você não é culpa sua. Você pode contar a Deus o que está carregando e do que precisa para se sentir em segurança.",
      "Reserve um minuto para contar a Deus o que aconteceu e do que você mais precisa agora. Pode escrever aqui ou orar em silêncio.",
    ],
    es: [
      "Contarle a Dios lo que pasó",
      "Lo que te pasó no es tu culpa. Puedes contarle a Dios lo que estás cargando y lo que necesitas para sentirte a salvo.",
      "Tómate un minuto para contarle a Dios lo que pasó y lo que más necesitas ahora. Puedes escribirlo aquí u orar en silencio.",
    ],
    ru: [
      "Рассказать Богу, что случилось",
      "В том, что с вами произошло, нет вашей вины. Можно рассказать Богу, что вы несёте, и что вам нужно, чтобы чувствовать себя в безопасности.",
      "Уделите минуту, чтобы рассказать Богу, что случилось и что вам сейчас нужнее всего. Можно написать здесь или помолиться в тишине.",
    ],
  },
};

export function prayerCopy(lang: Language, theme: string) {
  const row = words[theme === "venting" ? "sadness" : theme]?.[lang];
  return row ? { title: row[0], invitation: row[1], prompt: row[2] } : null;
}

// Older entries keep a snapshot. Refresh only our exact former Portuguese
// defaults for display, without changing the person's words or stored entry.
export function refreshPortuguesePrayerCopy<T extends { actionId: string; actionTitle: string; actionPrompt?: string }>(response: T, lang: Language): T {
  if (lang !== "pt" || response.actionId !== "A03") return response;
  const prayer = words.hopelessness.pt;
  return {
    ...response,
    actionTitle: response.actionTitle === "Orar sobre o peso de hoje" ? prayer[0] : response.actionTitle,
    actionPrompt: response.actionPrompt === "Reserve um minuto para contar a Deus o peso que sente. Pode escrever algumas palavras ou ficar em oração silenciosa." ? prayer[2] : response.actionPrompt,
  };
}
