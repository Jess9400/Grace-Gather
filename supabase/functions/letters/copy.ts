// Per language: subject | body | call to action. No user-generated text.
export const languages = ["pt", "en", "es", "ru"] as const;
export type Lang = typeof languages[number];
export const ui = {
  pt: [
    "Preferências de e-mail",
    "Cancelar inscrição",
    "Prévia",
    "Dia",
    "Você escolheu receber estas cartas.",
    "Confirmar meu e-mail",
  ],
  en: [
    "Email preferences",
    "Unsubscribe",
    "Preview",
    "Day",
    "You chose to receive these letters.",
    "Confirm my email",
  ],
  es: [
    "Preferencias de correo",
    "Cancelar suscripción",
    "Vista previa",
    "Día",
    "Elegiste recibir estas cartas.",
    "Confirmar mi correo",
  ],
  ru: [
    "Настройки рассылки",
    "Отписаться",
    "Пример",
    "День",
    "Вы подписались на эти письма.",
    "Подтвердить почту",
  ],
};
export const letters = {
  upgrade: [
    "bible",
    "Boas-vindas ao Grace & Gather Pro|Que bom ter você com a gente! Se tiver cinco minutos hoje, comece pelo devocional em Estudo bíblico. Leia o trecho e escolha uma ideia pra levar pro seu dia.\n\nNo diário, você pode fazer três registros guiados e três perguntas de acompanhamento por dia.\n\nQuer ir mais fundo? Explore palavras em grego e hebraico, faça até 60 perguntas sobre a Bíblia por mês ou convide um amigo para seguir um plano de leitura.|Abrir o estudo bíblico",
    "Welcome to Grace & Gather Pro|We’re glad you’re here! If you have five minutes today, start with the devotional in Bible Study. Read the passage and pick one idea to take into your day.\n\nIn your journal, you can write three guided entries and ask three follow-up questions each day.\n\nWant to go deeper? Explore Greek and Hebrew words, ask up to 60 Bible study questions a month or invite a friend to follow a reading plan with you.|Open Bible Study",
    "Te damos la bienvenida a Grace & Gather Pro|¡Qué alegría tenerte aquí! Si tienes cinco minutos, empieza con el devocional en Estudio bíblico. Lee el pasaje y elige una idea para llevar contigo hoy.\n\nEn tu diario puedes escribir tres entradas guiadas y hacer tres preguntas de seguimiento al día.\n\nPara profundizar, explora palabras en griego y hebreo, haz hasta 60 preguntas bíblicas al mes o invita a un amigo a seguir un plan de lectura contigo.|Abrir el estudio bíblico",
    "Добро пожаловать в Grace & Gather Pro!|Рады, что вы с нами! Если есть пять минут, откройте размышление дня в разделе изучения Библии. Прочитайте отрывок и выберите одну мысль, которую хочется запомнить.\n\nКаждый день в дневнике можно сделать три записи с подсказками и задать три уточняющих вопроса.\n\nХотите узнать больше? Изучайте греческие и древнееврейские слова, задавайте до 60 вопросов по Библии в месяц или пригласите друга вместе читать по плану.|Перейти к изучению Библии",
  ],
  welcome: [
    "diary",
    "Que bom ter você aqui|Hoje, comece com uma frase. “Querido Deus, o que eu mais queria te contar é…” O resto pode vir depois.|Abrir meu diário",
    "We’re glad you’re here|Start with one line today. “Dear God, the one thing I’d like to tell you is…” The rest can wait.|Open my journal",
    "Qué alegría tenerte aquí|Empieza con una frase. «Querido Dios, lo que más quiero contarte es…». Lo demás puede esperar.|Abrir mi diario",
    "Рады, что вы с нами|Начните с одной строки. «Господи, больше всего я хочу рассказать Тебе…» Остальное может подождать.|Открыть дневник",
  ],
  start: [
    "diary",
    "Como foi seu dia, de verdade?|Escreva sobre um momento que ficou na sua cabeça. Depois, leia o versículo e a reflexão que acompanham sua entrada.|Escrever uma frase",
    "How was your day, really?|Write about one moment you keep thinking about. Then read the verse and reflection alongside your entry.|Write one line",
    "¿Cómo te fue hoy, de verdad?|Escribe sobre un momento que sigues recordando. Después lee el versículo y la reflexión que acompañan tu texto.|Escribir una frase",
    "Как на самом деле прошёл ваш день?|Запишите один момент, к которому возвращаетесь мыслями. Прочитайте стих и размышление рядом с записью.|Написать строчку",
  ],
  discover: [
    "explore",
    "Uma pergunta pode abrir uma conversa|Na aba Descobrir, escolha uma discussão e leia duas opiniões diferentes. O que você diria naquela situação?|Descobrir conversas",
    "One question can open a conversation|In Discover, pick a discussion and read two different perspectives. What would you do in that situation?|Explore discussions",
    "Una pregunta puede abrir una conversación|En Descubrir, elige un debate y lee dos opiniones distintas. ¿Qué harías en esa situación?|Explorar conversaciones",
    "Разговор начинается с вопроса|Откройте обсуждение и прочитайте два разных мнения. Как бы вы поступили в такой ситуации?|Перейти к обсуждениям",
  ],
  week: [
    "diary",
    "Hoje, uma frase já basta|Se quiser tirar um minuto pra conversar com Deus, complete esta frase no diário. “Hoje eu queria agradecer por…”|Abrir meu diário",
    "One sentence is enough today|If you have a quiet minute, finish this thought in your journal. “Today I want to give thanks for…”|Open my journal",
    "Hoy basta con una frase|Si tienes un minuto de calma, completa esta frase en tu diario. «Hoy quiero dar gracias por…»|Abrir mi diario",
    "Сегодня достаточно одной строки|Если найдётся свободная минута, продолжите в дневнике фразу «Сегодня я хочу поблагодарить за…»|Открыть дневник",
  ],
  returning: [
    "bible",
    "Um convite pra recomeçar|Não precisa colocar nada em dia. Leia Mateus 11:28 devagar e escolha uma palavra pra levar com você.|Abrir a Bíblia",
    "A quiet place to begin again|There’s nothing to catch up on. Read Matthew 11:28 slowly and choose one word to carry into your day.|Open Bible study",
    "Una invitación a empezar de nuevo|No tienes que ponerte al día. Lee Mateo 11:28 sin prisa y elige una palabra para llevar contigo.|Abrir la Biblia",
    "Можно начать заново|Ничего не нужно наверстывать. Не спеша прочитайте Матфея 11:28 и выберите одно слово на сегодня.|Открыть Библию",
  ],
  tomorrow: [
    "gatherings",
    "Seu encontro é amanhã|Reserve um tempinho para a conversa. Confira o horário abaixo. Se preferir, pode vir só pra ouvir.|Ver encontro",
    "Your gathering is tomorrow|Set aside a little time for the conversation. Check your local time below. You’re welcome to just listen.|View gathering",
    "Tu encuentro es mañana|Reserva un momento para conversar. Consulta tu hora local abajo. También puedes venir solo a escuchar.|Ver encuentro",
    "Ваша встреча уже завтра|Ниже указано время в вашем часовом поясе. Можно прийти и просто послушать.|Посмотреть встречу",
  ],
  soon: [
    "gatherings",
    "Vamos começar em breve|Seu encontro começa daqui a pouco. Pegue os fones e venha quando estiver tudo pronto.|Abrir encontro",
    "We’re starting soon|Your gathering is about to begin. Grab your headphones and join when you’re ready.|Open gathering",
    "Empezamos en unos minutos|Tu encuentro está por comenzar. Prepara los auriculares y entra cuando quieras.|Abrir encuentro",
    "Скоро начинаем|До встречи осталось несколько минут. Подготовьте наушники и присоединяйтесь.|Открыть встречу",
  ],
  replies: [
    "discussions",
    "Tem resposta nova na conversa|Alguém respondeu à sua discussão. Abra o app pra ler e continuar a conversa no seu tempo.|Ver discussões",
    "Your conversation has a new reply|Someone replied to your discussion. Open the app to read it and respond in your own time.|See discussions",
    "Hay una respuesta nueva|Alguien respondió en tu debate. Abre la app y sigue la conversación cuando quieras.|Ver debates",
    "В обсуждении появился ответ|На вашу тему ответили. Откройте приложение и продолжите разговор, когда будет удобно.|Открыть обсуждения",
  ],
  feature: [
    "explore",
    "Uma conversa em vários idiomas|Abra uma discussão em outro idioma. Leia a tradução da história e dos comentários e toque em “Ver original” para comparar.|Explorar discussões",
    "One conversation, several languages|Open a discussion in another language. Read the translated story and comments, then tap “See original” to compare.|Explore discussions",
    "Una conversación en varios idiomas|Abre un debate en otro idioma. Lee la historia y los comentarios traducidos y toca «Ver original» para comparar.|Explorar debates",
    "Один разговор на разных языках|Откройте обсуждение на другом языке. Прочитайте перевод истории и комментариев и сравните с оригиналом.|Открыть обсуждения",
  ],
  founding: [
    "founding-members",
    "Um convite para os primeiros 100 membros fundadores|A proposta é acesso vitalício ao Pro com um pagamento único. Confira os detalhes e a disponibilidade antes de decidir.|Conhecer a proposta",
    "An invitation for our first 100 founding members|The offer is lifetime Pro with a single payment. Check the details and availability before you decide.|See the details",
    "Una invitación para los primeros 100 miembros fundadores|La propuesta es acceso de por vida a Pro con un solo pago. Consulta los detalles y la disponibilidad antes de decidir.|Ver detalles",
    "Приглашение для первых 100 участников-основателей|Предложение предусматривает бессрочный доступ к Pro за один платёж. Проверьте условия и доступность.|Узнать подробнее",
  ],
  sunday: [
    "diary",
    "Um minuto antes da semana começar|Leia Filipenses 2:4. Quem poderia se sentir lembrado com uma mensagem sua hoje?|Anotar um nome",
    "A minute before the week begins|Read Philippians 2:4. Who might feel remembered if you sent a short message today?|Write down a name",
    "Un minuto antes de empezar la semana|Lee Filipenses 2:4. ¿Quién se alegraría de recibir hoy un mensaje tuyo?|Anotar un nombre",
    "Минута перед началом недели|Прочитайте Филиппийцам 2:4. Кого сегодня обрадует короткое сообщение от вас?|Записать имя",
  ],
  debate: [
    "discussion?topic=7a0a3cf4-63aa-4309-9cf1-13dfcbb486ba",
    "Perdoar significa voltar a confiar?|E se uma amiga deixasse você assumir toda a culpa por um erro das duas? Depois de um pedido de desculpas, a amizade continuaria?|Ler a discussão",
    "Does forgiveness mean trusting again?|What if a friend let you take all the blame for a mistake you made together? If they apologized, would you still want to be friends?|Read the discussion",
    "¿Perdonar significa volver a confiar?|¿Y si una amiga te dejara cargar con toda la culpa por un error de las dos? Después de una disculpa, ¿seguiría la amistad?|Leer el debate",
    "Простить значит снова доверять?|Представьте, что подруга переложила на вас всю вину за общую ошибку. Можно ли остаться друзьями после извинения?|Прочитать обсуждение",
  ],
  friday: [
    "gatherings",
    "Vamos nos encontrar?|Confira os próximos encontros e escolha uma conversa que faça sentido pra você. Dá pra participar só ouvindo.|Ver agenda",
    "Shall we gather?|Browse upcoming gatherings and choose a conversation that interests you. You can always just listen.|See the calendar",
    "¿Nos encontramos?|Mira los próximos encuentros y elige una conversación que te interese. También puedes participar escuchando.|Ver agenda",
    "Встретимся?|Загляните в расписание и выберите интересную тему. Можно просто послушать.|Посмотреть расписание",
  ],
  prayer: [
    "diary",
    "Sete dias de oração|Reserve um minuto para esta oração.|Escrever minha oração",
    "Seven days of prayer|Take a minute for this prayer.|Write my prayer",
    "Siete días de oración|Dedica un minuto a esta oración.|Escribir mi oración",
    "Семь дней молитвы|Уделите этой молитве минуту.|Записать молитву",
  ],
  study: [
    "bible",
    "Uma semana na Bíblia|Leia devagar e pense na pergunta de hoje.|Abrir estudo bíblico",
    "A week in Scripture|Read slowly and consider today’s question.|Open Bible study",
    "Una semana en la Biblia|Lee despacio y piensa en la pregunta de hoy.|Abrir estudio bíblico",
    "Неделя с Библией|Прочитайте отрывок не спеша и подумайте над вопросом дня.|Открыть Библию",
  ],
  season: [
    "diary",
    "Uma pausa no Advento|Acenda uma vela se quiser e escreva sobre algo que você espera com esperança.|Abrir diário",
    "A pause for Advent|Light a candle if you like and write about something you’re waiting for with hope.|Open journal",
    "Una pausa en Adviento|Si quieres, enciende una vela y escribe sobre algo que esperas con ilusión.|Abrir diario",
    "Минута тишины в Адвент|Если хотите, зажгите свечу и напишите о том, чего ждёте с надеждой.|Открыть дневник",
  ],
  milestone: [
    "explore",
    "Cada conversa começa com alguém|Veja quantas discussões a comunidade já abriu. Obrigada por fazer parte dela.|Ver conversas",
    "Every conversation starts with someone|See how many discussions our community has opened. Thank you for being part of it.|Explore discussions",
    "Cada conversación empieza con alguien|Mira cuántos debates ha abierto la comunidad. Gracias por ser parte de ella.|Ver debates",
    "Каждый разговор кто-то начинает|Посмотрите, сколько тем уже открыто в сообществе. Спасибо, что вы с нами.|К обсуждениям",
  ],
  founders: [
    "diary",
    "Uma carta da Jessica e da Taya|Queríamos um lugar onde uma frase já fosse o começo de uma oração. Foi assim que pensamos no diário. O que você escreveria hoje?|Abrir o diário",
    "A note from Jessica and Taya|We wanted a place where one sentence could be the start of a prayer. That’s how we imagined the journal. What would you write today?|Open the journal",
    "Una carta de Jessica y Taya|Queríamos un espacio donde una frase pudiera ser el inicio de una oración. Así imaginamos el diario. ¿Qué escribirías hoy?|Abrir el diario",
    "Письмо от Джессики и Таи|Мы хотели создать место, где даже одна фраза может стать началом молитвы. Так появился замысел дневника. Что бы вы написали сегодня?|Открыть дневник",
  ],
  feedback: [
    "help",
    "O que podemos melhorar?|Se pudesse mudar uma coisa no Grace & Gather, qual seria? Conte pra gente pelo suporte.|Falar com a equipe",
    "What could we improve?|If you could change one thing in Grace & Gather, what would it be? Tell us through support.|Contact us",
    "¿Qué podemos mejorar?|Si pudieras cambiar algo en Grace & Gather, ¿qué sería? Cuéntanos a través de soporte.|Escribir al equipo",
    "Что нам улучшить?|Если бы вы могли изменить одну вещь в Grace & Gather, что бы вы выбрали? Напишите нам через поддержку.|Связаться с нами",
  ],
  invite: [
    "explore",
    "Uma conversa pra dividir com alguém|Encontrou uma pergunta que te fez pensar? Use o botão de compartilhar na discussão e envie para um amigo.|Escolher uma conversa",
    "A conversation worth sharing|Found a question that made you think? Use the share button in a discussion to send it to a friend.|Choose a discussion",
    "Una conversación para compartir|¿Encontraste una pregunta que te hizo pensar? Compártela con un amigo desde el debate.|Elegir un debate",
    "Разговор, которым хочется поделиться|Нашли интересный вопрос? Поделитесь обсуждением с другом с помощью кнопки отправки.|Выбрать тему",
  ],
} as const;
export type Kind = keyof typeof letters;
export const series = {
  prayer: {
    pt:
      "Deus, me ajuda a perceber um presente simples de hoje.|Me dá paciência pra escutar sem interromper.|Me mostra a quem eu posso pedir perdão.|Me ajuda a descansar sem culpa.|Me dá coragem pra dar o primeiro passo.|Que eu saiba acolher quem chega.|Obrigado por caminhar comigo nesta semana.",
    en:
      "God, help me notice one small gift today.|Give me patience to listen without interrupting.|Show me who I might owe an apology.|Help me rest without guilt.|Give me courage to take the first step.|Help me welcome someone new.|Thank you for walking with me this week.",
    es:
      "Dios, ayúdame a ver un regalo sencillo de hoy.|Dame paciencia para escuchar sin interrumpir.|Muéstrame a quién podría pedir perdón.|Ayúdame a descansar sin culpa.|Dame valor para dar el primer paso.|Ayúdame a recibir a quien llega.|Gracias por caminar conmigo esta semana.",
    ru:
      "Господи, помоги заметить маленький подарок этого дня.|Дай мне терпение слушать, не перебивая.|Покажи, у кого мне стоит попросить прощения.|Помоги мне отдыхать без чувства вины.|Дай мне смелость сделать первый шаг.|Помоги мне тепло встретить нового человека.|Спасибо, что Ты был рядом всю эту неделю.",
  },
  study: {
    pt:
      "Mateus 6:34 — O que pode esperar até amanhã?|Lucas 10:33–35 — Quem precisa de cuidado hoje?|Tiago 1:19 — Como ouvir melhor?|Mateus 18:21–22 — O que torna o perdão difícil?|Filipenses 4:6 — O que quero levar a Deus?|João 15:12 — Como mostrar amor na prática?|Colossenses 3:15 — Pelo que agradeço?",
    en:
      "Matthew 6:34 — What can wait until tomorrow?|Luke 10:33–35 — Who needs care today?|James 1:19 — How could I listen better?|Matthew 18:21–22 — What makes forgiveness hard?|Philippians 4:6 — What can I bring to God?|John 15:12 — What does love look like in action?|Colossians 3:15 — What am I grateful for?",
    es:
      "Mateo 6:34 — ¿Qué puede esperar hasta mañana?|Lucas 10:33–35 — ¿Quién necesita atención hoy?|Santiago 1:19 — ¿Cómo puedo escuchar mejor?|Mateo 18:21–22 — ¿Qué dificulta el perdón?|Filipenses 4:6 — ¿Qué quiero llevar a Dios?|Juan 15:12 — ¿Cómo demostrar amor con hechos?|Colosenses 3:15 — ¿Qué agradezco?",
    ru:
      "Матфея 6:34 — Что подождёт до завтра?|Луки 10:33–35 — Кому нужна забота?|Иакова 1:19 — Как лучше слушать?|Матфея 18:21–22 — Что мешает прощать?|Филиппийцам 4:6 — С чем я хочу обратиться к Богу?|Иоанна 15:12 — Как проявить любовь на деле?|Колоссянам 3:15 — За что я благодарю?",
  },
};
