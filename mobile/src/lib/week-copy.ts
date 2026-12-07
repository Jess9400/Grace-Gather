import type { WeekLanguage } from "./week-together";

// The words around "A week together", in the languages its questions are written in.
const words = {
  eyebrow: ["A week together", "Uma semana juntos"],
  opensAtFour: ["Opens with 4", "Abre com 4"],
  first: ["Be the first. It opens with 4.", "Seja a primeira pessoa. Abre com 4."],
  waitingOne: ["1 person is in. It opens with 4.", "1 pessoa já entrou. Abre com 4."],
  waiting: ["{n} are in. It opens with 4.", "{n} já entraram. Abre com 4."],
  oneMore: ["{n} are in. One more and it opens.", "{n} já entraram. Falta só mais uma pessoa."],
  enough: ["{n} are in. It is opening now.", "{n} já entraram. Está abrindo agora."],
  join: ["Join them", "Entrar no grupo"],
  joinFirst: ["Join", "Entrar"],
  open: ["Open", "Abrir"],
  yourGroup: ["Your group", "Seu grupo"],
  day: ["Day {n} of 7", "Dia {n} de 7"],
  week: ["Week {n}", "Semana {n}"],
  beforeTitle: ["Before you join", "Antes de entrar"],
  adult: ["I am 18 or older", "Tenho 18 anos ou mais"],
  rules: [
    "Be kind. No dating, selling or links. Messages are checked before the group sees them.",
    "Trate todos com carinho. Nada de paquera, vendas ou links. As mensagens passam por uma verificação antes de aparecer no grupo.",
  ],
  youreIn: ["You’re in.", "Você entrou."],
  inEnough: [
    "{n} people are here, so this group is opening now.",
    "{n} pessoas já estão aqui, então este grupo está abrindo agora.",
  ],
  inWaiting: [
    "{n} of 4 so far. The group opens as soon as four people are in, and lasts seven days from then.",
    "{n} de 4 até agora. O grupo abre assim que quatro pessoas entrarem e dura sete dias a partir daí.",
  ],
  invite: ["Invite a friend to this group", "Convidar alguém para este grupo"],
  inviteText: [
    "I joined a small group on Grace & Gather: seven days, one question a day. Come with me: https://www.graceandgather.online",
    "Entrei em um pequeno grupo no Grace & Gather: sete dias, uma pergunta por dia. Vem comigo: https://www.graceandgather.online",
  ],
  changeMind: ["Change my mind", "Mudei de ideia"],
  openWeek: [
    "This week is yours. No questions, only each other.",
    "Esta semana é de vocês. Sem perguntas, só uns com os outros.",
  ],
  write: ["Write to the group…", "Escreva para o grupo…"],
  pendingReview: ["Waiting for a safety check. Only you can see this for now.", "Aguardando a verificação de segurança. Só você pode ver esta mensagem por enquanto."],
  send: ["Send", "Enviar"],
  empty: ["Be the first to answer.", "Seja a primeira pessoa a responder."],
  keepTitle: ["Keep meeting next week?", "Continuar na próxima semana?"],
  keepBody: [
    "If at least four of you say yes, the group stays open another week for those who want to stay. Said yes so far: {n}.",
    "Se pelo menos quatro disserem sim, o grupo fica aberto por mais uma semana para quem quiser ficar. Já disseram sim: {n}.",
  ],
  keepYes: ["Yes, I’ll stay", "Sim, eu fico"],
  keepNo: ["This was enough", "Para mim foi o bastante"],
  ended: [
    "This week has ended. Its messages are deleted three days after the end.",
    "Esta semana terminou. As mensagens são apagadas três dias depois do fim.",
  ],
  next: ["See the next group", "Ver o próximo grupo"],
  appearAs: ["Others will see you as {name}.", "As pessoas vão ver você como {name}."],
  newAnswers: ["New answers", "Novas respostas"],
  today: ["Today", "Hoje"],
  answered: ["{n} of {m} have answered", "{n} de {m} já responderam"],
  keepInTouch: [
    "The group closes soon. Add the people you want to keep talking to as friends.",
    "O grupo fecha em breve. Adicione como amigos as pessoas com quem você quer continuar conversando.",
  ],
  keepInTouchEnded: [
    "You can still add people from this group as friends until its messages are deleted.",
    "Você ainda pode adicionar pessoas deste grupo como amigos até as mensagens serem apagadas.",
  ],
  seePeople: ["See the people in this group", "Ver as pessoas deste grupo"],
  groupsIntro: [
    "Chat groups meet for seven days, with one question a day.",
    "Os grupos de conversa se reúnem por sete dias, com uma pergunta por dia.",
  ],
  groupsOffline: [
    "Groups could not be loaded just now. Please try again in a moment.",
    "Não foi possível carregar os grupos agora. Tente de novo daqui a pouco.",
  ],
  people: ["People in this group", "Pessoas neste grupo"],
  you: ["You", "Você"],
  addFriend: ["Add friend", "Adicionar"],
  sent: ["Request sent", "Pedido enviado"],
  friends: ["Friends", "Amigos"],
  incoming: ["Asked to be your friend", "Pediu sua amizade"],
  peopleNote: [
    "Friends can write to each other after the group ends, in Friends and messages.",
    "Amigos podem continuar conversando depois que o grupo termina, em Amigos e mensagens.",
  ],
  leave: ["Leave group", "Sair do grupo"],
  report: ["Report", "Denunciar"],
  block: ["Block", "Bloquear"],
  reported: ["Thank you. Our team will look at it.", "Obrigado. Nossa equipe vai olhar."],
  youreInShort: ["You’re in", "Você entrou"],
  group: ["Group", "Grupo"],
  // One name everywhere: a group.
  chatGroup: ["Group", "Grupo"],
  viewGroup: ["View group", "Ver grupo"],
  noJoinedGroups: ["You haven’t joined a chat group yet.", "Você ainda não entrou em um grupo de conversa."],
  groupNextOpening: ["Next opening {date}", "Próxima abertura {date}"],
  noLiveGroups: ["No chat groups are live right now.", "Nenhum grupo de conversa está aberto agora."],
  noUpcomingGroups: ["No upcoming chat groups right now.", "Não há próximos grupos de conversa agora."],
  groupJoinable: ["Open now · places available", "Aberto agora · vagas disponíveis"],
  groupJoiningClosed: ["In progress · joining closed", "Em andamento · inscrições encerradas"],
  joinLiveGroup: ["Join live group", "Entrar no grupo aberto"],
  groupClosed: ["This live group is no longer taking new members.", "Este grupo aberto não aceita mais novas pessoas."],
  joinNextGroup: ["Join the next group", "Entrar no próximo grupo"],
  exploreGroups: ["Find a group", "Encontrar um grupo"],
  editProfile: ["Edit profile", "Editar perfil"],
  addProfileName: ["Add a name in your profile to join.", "Adicione um nome ao seu perfil para participar."],
  noMatchingGroups: ["No groups match your search.", "Nenhum grupo corresponde à sua busca."],
  joinAvailability: [
    "You can join an open group with room, or join the next one as it forms.",
    "Você pode entrar em um grupo aberto com vagas ou participar da formação do próximo.",
  ],
  alreadyInGroup: [
    "You can join one chat group at a time.",
    "Você pode participar de um grupo de conversa por vez.",
  ],
  openYourGroup: ["Open your group", "Abrir seu grupo"],
  dayShort: ["Day {n}", "Dia {n}"],
  suggestGroup: ["Suggest a group", "Sugerir um grupo"],
  groupsTitle: ["Groups", "Grupos"],
  groupsLead: [
    "A few people, seven days, by writing. A group opens when 4 people are in.",
    "Poucas pessoas, sete dias, por escrito. Um grupo abre quando 4 pessoas entram.",
  ],
  groupsSearch: ["Search groups", "Buscar grupos"],
  groupsOpenNow: ["Open now", "Abertos agora"],
  groupsOpenNowHint: ["you can still join in the first two days", "ainda dá para entrar nos dois primeiros dias"],
  groupsWaiting: ["Waiting to open", "Esperando para abrir"],
  groupsWaitingHint: ["closest to opening first", "os mais perto de abrir primeiro"],
  groupsMissing: [
    "Don’t see what you’re looking for?",
    "Não encontrou o que procura?",
  ],
  suggestIntro: [
    "What would you like to talk about with a few others? If we approve it, it appears among the groups and you are in it from the start.",
    "Sobre o que você gostaria de conversar com algumas pessoas? Se aprovarmos, ele aparece entre os grupos e você já começa dentro dele.",
  ],
  suggestRules: [
    "Same as every group: it opens when 4 people are in, holds up to 8, and lasts seven days. If 4 have not joined within 7 days, it closes. No questions each day: you simply talk about it.",
    "Igual a todo grupo: abre quando 4 pessoas entram, cabe até 8 e dura sete dias. Se 4 pessoas não entrarem em 7 dias, ele fecha. Não há perguntas diárias: vocês simplesmente conversam sobre o tema.",
  ],
  suggestTitle: ["What is it about?", "Sobre o que é?"],
  suggestTitleHint: ["For example: New in Lisbon, Grief, Night shift workers", "Por exemplo: Recém-chegados em Lisboa, Luto, Quem trabalha à noite"],
  suggestLead: ["One line about it (optional)", "Uma frase sobre ele (opcional)"],
  suggestSend: ["Send suggestion", "Enviar sugestão"],
  suggestNeedsName: ["Add a name in your profile to suggest a group.", "Adicione um nome ao seu perfil para sugerir um grupo."],
  suggestThanks: [
    "Thank you. We will look at it soon and let you know.",
    "Obrigado. Vamos olhar em breve e avisaremos você.",
  ],
  suggestPending: ["Waiting for review: {title}", "Aguardando revisão: {title}"],
  suggestApproved: ["Approved: {title}", "Aprovado: {title}"],
  suggestDeclined: ["Not opened this time: {title}", "Não foi aberto desta vez: {title}"],
  suggestOnePending: [
    "Your last idea is still waiting for review.",
    "Sua última ideia ainda está aguardando revisão.",
  ],
  suggestTooMany: [
    "You can suggest up to three groups a month.",
    "Você pode sugerir até três grupos por mês.",
  ],
  tellMeOpen: ["Tell me when it opens", "Avise-me quando abrir"],
  tellMeOpenOn: [
    "You’ll get a notification when your group opens.",
    "Você vai receber uma notificação quando o seu grupo abrir.",
  ],
  morning: ["Tell me each morning", "Avise-me toda manhã"],
  morningOn: ["You’ll get each day’s question in the morning.", "Você vai receber a pergunta de cada dia pela manhã."],
  morningOff: ["Turn off", "Desativar"],
  morningDenied: [
    "Notifications are off for Grace & Gather. You can turn them on in Settings.",
    "As notificações estão desativadas para o Grace & Gather. Você pode ativá-las nos Ajustes.",
  ],
  opensToday: ["Your group opens today. Come and say hello.", "Seu grupo abre hoje. Venha dizer olá."],
  noLinks: ["Words only here: please leave out links.", "Aqui só palavras: por favor, sem links."],
  slow: ["A little slower, please. Try again in a moment.", "Um pouco mais devagar, por favor. Tente de novo daqui a pouco."],
  failed: ["That did not go through. Please try again.", "Não deu certo. Tente de novo."],
} satisfies Record<string, [string, string]>;

export function weekCopy(language: WeekLanguage, key: keyof typeof words, values: Record<string, number | string> = {}) {
  let text: string = words[key][language === "pt" ? 1 : 0];
  for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, String(value));
  return text;
}

/** What the card says about a group that has not opened yet. */
export function weekFormingLine(language: WeekLanguage, count: number) {
  if (count <= 0) return weekCopy(language, "first");
  if (count >= 4) return weekCopy(language, "enough", { n: count });
  if (count === 1) return weekCopy(language, "waitingOne");
  if (count === 3) return weekCopy(language, "oneMore", { n: count });
  return weekCopy(language, "waiting", { n: count });
}
