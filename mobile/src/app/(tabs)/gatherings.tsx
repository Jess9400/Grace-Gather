import { useCallback, useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Body, Heading, Screen, colors } from "../../components/community-ui";
import { serif } from "../../components/quiet-ui";
import { CelestialAvatar } from "../../components/MemberAvatar";
import SafetyFooter from "../../components/SafetyFooter";
import WeekArt, { weekArtView } from "../../components/WeekArt";
import OneLine from "../../components/OneLine";
import { WORDS as WORD_LETTERS } from "../../lib/one-line";
import { useApp } from "../../lib/state";
import { useClock } from "../../lib/use-clock";
import { useCommunity } from "../../lib/discussion-state";
import { useUnreadCounts } from "../../lib/notification-counts";
import { avatarVariant } from "../../lib/avatar";
import { visibleTopics, canReadPost } from "../../lib/discussion-model";
import { friends as friendsCommand, type Friend } from "../../lib/friends";
import { gathering, type Gathering } from "../../lib/gatherings";
import { nextSessionPerSeries } from "../../lib/gathering-list";
import { storyText } from "../../lib/discover";
import { journalReturnId } from "../../lib/journal-navigation";
import {
  weekDayNumber,
  weekGroups,
  weekHasNew,
  weekLanguage,
  weekRoomParams,
  weekSeenAt,
  weekStateFor,
  weekTopic,
  weekTopicIdsFor,
  type WeekState,
} from "../../lib/week-together";
import { weekCopy, weekFormingLine } from "../../lib/week-copy";
import type { Language } from "../../lib/content";
import { recall, rememberPart } from "../../lib/remember";

type Hub = { people: Friend[]; week: WeekState | null; sessions: Gathering[] };

const SCENES = {
  catholic: require("../../../assets/church/scenes/catholic-night.jpg"),
  orthodox: require("../../../assets/church/scenes/orthodox-night.jpg"),
  protestant: require("../../../assets/church/scenes/protestant-night.jpg"),
};

// Words on this page, in every language the app speaks.
const WORDS = {
  title: ["Gather", "Reunir", "Reunirse", "Вместе"],
  intro: [
    "Find your people. Talk, pray and meet together.",
    "Encontre sua gente. Conversem, orem e se encontrem.",
    "Encuentra a tu gente. Conversen, oren y reúnanse.",
    "Найдите своих. Общайтесь, молитесь и встречайтесь.",
  ],
  people: ["Your people", "Sua gente", "Tu gente", "Свои люди"],
  chats: ["Friends & chats", "Amigos e conversas", "Amigos y chats", "Друзья и чаты"],
  peopleEmpty: [
    "Your group and your friends will appear here.",
    "Seu grupo e seus amigos vão aparecer aqui.",
    "Tu grupo y tus amigos aparecerán aquí.",
    "Здесь появятся ваша группа и друзья.",
  ],
  add: ["Add", "Adicionar", "Añadir", "Добавить"],
  group: ["Group", "Grupo", "Grupo", "Группа"],
  groups: ["Groups", "Grupos", "Grupos", "Группы"],
  groupsHint: [
    "a few people, seven days",
    "poucas pessoas, sete dias",
    "pocas personas, siete días",
    "несколько человек, семь дней",
  ],
  all: ["All", "Todos", "Todos", "Все"],
  gatherings: ["Gatherings", "Encontros", "Encuentros", "Встречи"],
  gatheringsHint: ["by voice, at a set time", "por voz, em hora marcada", "por voz, a una hora fija", "голосом, в назначенное время"],
  calendar: ["Calendar", "Calendário", "Calendario", "Календарь"],
  noGatherings: [
    "No gatherings are planned yet. See the calendar for later dates.",
    "Ainda não há encontros marcados. Veja o calendário para datas futuras.",
    "Todavía no hay encuentros programados. Mira el calendario para fechas futuras.",
    "Встреч пока не запланировано. Смотрите календарь.",
  ],
  today: ["Today", "Hoje", "Hoy", "Сегодня"],
  going: ["I’m going", "Eu vou", "Voy", "Я приду"],
  youreGoing: ["you’re going", "você vai", "vas a ir", "вы придёте"],
  hostedBy: ["hosted by {name}", "com {name}", "con {name}", "ведёт {name}"],
  // Short, so the gathering's own name and time are never cut to make room.
  live: ["Live", "Ao vivo", "En vivo", "Идёт"],
  discussions: ["Discussions", "Discussões", "Conversaciones", "Обсуждения"],
  discussionsHint: ["open to everyone", "abertas a todos", "abiertas a todos", "открыты для всех"],
  startDiscussion: ["Start a discussion", "Começar uma discussão", "Empezar una conversación", "Начать обсуждение"],
  startDiscussionHint: [
    "About a verse or anything on your heart",
    "Sobre um versículo ou o que estiver no coração",
    "Sobre un versículo o lo que lleves en el corazón",
    "О стихе или о том, что на сердце",
  ],
  replies: ["{n} replies", "{n} respostas", "{n} respuestas", "Ответов: {n}"],
  oneReply: ["1 reply", "1 resposta", "1 respuesta", "1 ответ"],
  noReplies: ["Be the first to reply", "Seja a primeira resposta", "Sé el primero en responder", "Ответьте первым"],
  noMatch: [
    "No matching gathering was found. You can explore others below.",
    "Não encontramos um encontro correspondente. Você pode explorar outros abaixo.",
    "No encontramos un encuentro que coincida. Puedes explorar otros abajo.",
    "Подходящей встречи не нашлось. Другие встречи можно посмотреть ниже.",
  ],
} satisfies Record<string, [string, string, string, string]>;
const INDEX: Record<Language, number> = { en: 0, pt: 1, es: 2, ru: 3 };

// The Gather tab: the people you have, a group to join, the next gatherings,
// and a discussion, all on one screen. Each kind has its own shape, so a
// newcomer can tell them apart at a glance: a big picture card for a group,
// dated rows for gatherings, one small line for a discussion. The calendar
// and full lists are one tap away.
export default function Gatherings() {
  const now = useClock();
  const { journalMatch, returnEntry } = useLocalSearchParams<{ journalMatch?: string; returnEntry?: string }>();
  const { profile, entries } = useApp();
  const say = (key: keyof typeof WORDS, values: Record<string, string | number> = {}) => {
    let text: string = WORDS[key][INDEX[profile.language]];
    for (const [name, value] of Object.entries(values)) text = text.replace(`{${name}}`, String(value));
    return text;
  };
  const { userId, state: community, reload } = useCommunity();
  const counts = useUnreadCounts();
  const groupLang = weekLanguage(profile.language);
  // What this page showed last is shown at once and refreshed behind it.
  const hubKey = `hub:${groupLang ?? ""}`;
  const last = recall<Hub>(hubKey);
  const [freshPeople, setFreshPeople] = useState<Friend[] | null>(null);
  const [freshWeek, setFreshWeek] = useState<WeekState | null>(null);
  const [seen, setSeen] = useState("");
  const [freshSessions, setFreshSessions] = useState<Gathering[] | null>(null);
  const people = freshPeople ?? last?.people ?? [];
  const week = freshWeek ?? last?.week ?? null;
  const sessions = freshSessions ?? last?.sessions ?? [];

  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const jobs: Promise<unknown>[] = [
      gathering("list").then((list: Gathering[]) => {
        setFreshSessions(list);
        rememberPart<Hub>(hubKey, { sessions: list });
      }).catch(() => {}),
    ];
    if (userId) {
      jobs.push(friendsCommand("list").then((data: { links: Friend[] }) => {
        const accepted = data.links.filter((link) => link.status === "accepted");
        setFreshPeople(accepted);
        rememberPart<Hub>(hubKey, { people: accepted });
      }).catch(() => {}));
      jobs.push(reload(undefined, true, "").catch(() => {}));
    }
    if (userId && groupLang) {
      jobs.push(weekStateFor(groupLang).then((value) => {
        setFreshWeek(value);
        rememberPart<Hub>(hubKey, { week: value });
      }).catch(() => {}));
      jobs.push(weekSeenAt().then(setSeen).catch(() => {}));
    }
    await Promise.all(jobs);
  }, [userId, groupLang, reload, hubKey]);
  useFocusEffect(useCallback(() => {
    void load();
    const timer = setInterval(() => void load(), 30000);
    return () => clearInterval(timer);
  }, [load]));

  // Your people: your group first, then friends with unread messages first.
  const unread = new Map(counts?.friendThreads.map((t) => [t.link_id, Number(t.unread)]) ?? []);
  const activeGroups = weekGroups(week).filter((group) => !group.ended);
  const mine = activeGroups[0];
  const shownFriends = [...people]
    .sort((a, b) => (unread.get(b.id) ?? 0) - (unread.get(a.id) ?? 0))
    .slice(0, mine ? 3 : 4);

  // The next two gatherings (one per weekly series), live ones first.
  const next = nextSessionPerSeries(sessions.filter((g) =>
    g.status === "published" && Date.parse(g.ends_at) > now)).slice(0, 2);
  const reserve = async (id: string) => {
    setBusy(id);
    try {
      await gathering("reserve", { id });
      const list: Gathering[] = await gathering("list");
      setFreshSessions(list);
      rememberPart<Hub>(hubKey, { sessions: list });
    } catch {
      router.push({ pathname: "/gathering/[id]", params: { id } });
    } finally {
      setBusy("");
    }
  };

  // The newest discussion anyone can read.
  const topic = visibleTopics(community)[0];
  const replies = topic ? topic.replies.filter((reply) => canReadPost(community, reply)).length : 0;
  const scene = SCENES[(profile.tradition as keyof typeof SCENES)] ?? SCENES.protestant;

  return (
    <Screen place="gather" back={!!journalReturnId(returnEntry, entries)} home>
      <View style={{ gap: 6 }}>
        <Heading>{say("title")}</Heading>
        <Body>{say("intro")}</Body>
      </View>
      {journalMatch === "none" && <Body>{say("noMatch")}</Body>}

      <Section label={say("people")} link={say("chats")}
        onLink={() => router.push({ pathname: "/friends", params: { view: "friends" } })}>
        <View style={s.people}>
          {mine && (
            <Bubble label={say("group")} dot={(counts?.people.group ?? 0) > 0}
              onPress={() => activeGroups.length > 1
                ? router.push({ pathname: "/friends", params: { view: "groups" } })
                : router.push({ pathname: "/week", params: weekRoomParams(mine.id) })}>
              <View style={s.candles}>
                {[0, 1, 2, 3, 4].map((i) => <View key={i} style={[s.candle, mine.status !== "open" && i > 0 && s.candleOff]} />)}
              </View>
            </Bubble>
          )}
          {shownFriends.map((friend) => (
            <Bubble key={friend.id} label={friend.name} dot={(unread.get(friend.id) ?? 0) > 0}
              onPress={() => router.push({ pathname: "/friends", params: { view: "friendChats", chat: friend.id } })}>
              <CelestialAvatar variant={avatarVariant(friend.peer)} size={52} />
            </Bubble>
          ))}
          <Bubble label={say("add")} dashed onPress={() => router.push({ pathname: "/friends", params: { view: "find" } })}>
            <Ionicons name="add" size={26} color={colors.goldInk} />
          </Bubble>
          {!mine && !shownFriends.length && <Text style={s.emptyPeople}>{say("peopleEmpty")}</Text>}
        </View>
      </Section>

      {!!groupLang && (
        <Section label={say("groups")} hint={say("groupsHint")} link={say("all")}
          onLink={() => router.push("/groups")}>
          {week && <GroupCard state={week} seen={seen} tradition={profile.tradition} language={groupLang} />}
        </Section>
      )}

      <Section label={say("gatherings")} hint={say("gatheringsHint")} link={say("calendar")}
        onLink={() => router.push("/gather-calendar")}>
        {next.length ? (
          <View style={s.list}>
            {next.map((g, i) => {
              const start = new Date(g.starts_at);
              const live = Date.parse(g.starts_at) <= now;
              const isToday = start.toDateString() === new Date(now).toDateString();
              const time = start.toLocaleTimeString(profile.language, { hour: "numeric", minute: "2-digit" });
              const mineToo = g.reserved || g.hosting;
              return (
                <Pressable key={g.id} accessibilityRole="button"
                  onPress={() => router.push({ pathname: "/gathering/[id]", params: { id: g.id } })}
                  style={[s.row, i > 0 && s.rowLine]}>
                  {/* A small calendar leaf: weekday and date, the same shape every
                      day. Today's leaf is lit in cream instead of squeezing the
                      word "today" into it; the word goes in the line beside it. */}
                  <View style={[s.date, isToday && s.dateToday]}>
                    <Text style={[s.dateDay, isToday && s.dateTodayText]} numberOfLines={1}>
                      {start.toLocaleDateString(profile.language, { weekday: "short" }).replace(".", "").toUpperCase()}
                    </Text>
                    <Text style={[s.dateNum, isToday && s.dateTodayText]}>{start.getDate()}</Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: "row" }}>
                      <OneLine text={storyText(g.title, profile.language)} style={s.rowTitle}
                        size={16} spacing={0} smallest={12.5} letter={WORD_LETTERS} wrapIfCramped wrapSize={15} />
                    </View>
                    <View style={{ flexDirection: "row" }}>
                      <OneLine
                        text={`${isToday ? `${say("today")} · ` : ""}${time} · ${mineToo ? say("youreGoing") : say("hostedBy", { name: g.host_name })}`}
                        style={s.rowNote} size={13} spacing={0} smallest={10.5} letter={WORD_LETTERS} />
                    </View>
                  </View>
                  {live ? (
                    <View style={s.live}><Text style={s.liveText}>{say("live").toUpperCase()}</Text></View>
                  ) : mineToo ? (
                    <View style={s.check}><Ionicons name="checkmark" size={18} color={colors.goldInk} /></View>
                  ) : (
                    <Pressable accessibilityRole="button" disabled={busy === g.id} onPress={() => void reserve(g.id)}
                      style={[s.going, busy === g.id && { opacity: 0.5 }]}>
                      <Text style={s.goingText}>{say("going")}</Text>
                    </Pressable>
                  )}
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Body small>{say("noGatherings")}</Body>
        )}
      </Section>

      <Section label={say("discussions")} hint={say("discussionsHint")} link={say("all")}
        onLink={() => router.push("/all-discussions")}>
        <Pressable accessibilityRole="button"
          onPress={() => topic
            ? router.push({ pathname: "/discussion", params: { topic: topic.id } })
            : router.push({ pathname: "/friends", params: { compose: "1" } })}
          style={s.discussion}>
          <Image source={scene} style={s.thumb} resizeMode="cover" accessible={false} />
          <View style={{ flex: 1, gap: 2 }}>
            {/* Set smaller before it wraps, so "…you feel nothing" does not
                leave one word on a second line. */}
            <View style={{ flexDirection: "row" }}>
              <OneLine text={topic ? topic.title : say("startDiscussion")} style={s.rowTitle}
                size={16} spacing={0} smallest={12.5} letter={WORD_LETTERS} wrapIfCramped wrapSize={15} />
            </View>
            <Text style={s.rowNote} numberOfLines={1}>
              {topic
                ? replies === 0 ? say("noReplies") : replies === 1 ? say("oneReply") : say("replies", { n: replies })
                : say("startDiscussionHint")}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </Pressable>
      </Section>
      <SafetyFooter />
    </Screen>
  );
}

// One compact card: your own group (its candles, today's question, new
// answers) or, before you join one, the group closest to opening.
function GroupCard({ state, seen, tradition, language }: {
  state: WeekState; seen: string; tradition: string; language: NonNullable<ReturnType<typeof weekLanguage>>;
}) {
  const say = (key: Parameters<typeof weekCopy>[1], values?: Record<string, string | number>) => weekCopy(language, key, values);
  const mine = weekGroups(state).find((group) => !group.ended);
  const people = useUnreadCounts()?.people;
  const openRoom = () => router.push({ pathname: "/week", params: weekRoomParams(mine?.id) });
  if (mine?.status === "open") {
    const topic = weekTopic(mine.topic, language);
    if (!topic) return null;
    const day = weekDayNumber(mine.startsOn);
    const question = mine.week > 1 ? say("openWeek") : topic.days[day - 1]?.question ?? (topic.lead || topic.title);
    const fresh = mine.id && people?.groupUnread
      ? (people.groupUnread[mine.id] ?? 0) > 0
      : weekHasNew(mine, seen);
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${topic.title}. ${say("day", { n: day })}. ${question}`}
        onPress={openRoom} style={({ pressed }) => [s.groupCard, s.groupMine, pressed && { opacity: 0.85 }]}>
        <View style={s.candlesRow}>
          {[1, 2, 3, 4, 5, 6, 7].map((n) => <View key={n} style={[s.bigCandle, n > day && s.candleOff]} />)}
          <Text style={s.groupEyebrow}>{`  ${say("day", { n: day })}`.toUpperCase()}</Text>
        </View>
        <Text style={s.groupQuestion} numberOfLines={2}>{question}</Text>
        <View style={s.groupRow}>
          <Text style={s.groupNote} numberOfLines={1}>
            {topic.title}{fresh ? <Text style={{ color: "#E6CE99" }}>{`  ·  ${say("newAnswers")}`}</Text> : null}
          </Text>
          <View style={s.groupButton}><Text style={s.groupButtonText}>{say("open")}</Text></View>
        </View>
      </Pressable>
    );
  }
  // Waiting in a group, or not in one yet: the topic closest to opening.
  const id = mine?.topic ?? [...weekTopicIdsFor(language)]
    .sort((a, b) => (state.forming[b]?.count ?? 0) - (state.forming[a]?.count ?? 0))[0];
  const topic = id ? weekTopic(id, language) : null;
  if (!topic) return null;
  const count = mine ? mine.count : state.forming[topic.id]?.count ?? 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${topic.title}. ${weekFormingLine(language, count)}`}
      onPress={() => mine ? openRoom() : router.push({ pathname: "/week", params: { topic: topic.id, stage: "upcoming" } })}
      style={({ pressed }) => [s.groupCard, pressed && { opacity: 0.85 }]}>
      <WeekArt tradition={tradition} view={weekArtView(topic.id)} crossAt={102} style={s.groupArt}>
        <View style={s.groupVeil}>
          <Text style={s.groupEyebrow}>{say("opensAtFour").toUpperCase()}</Text>
          <Text style={s.groupTitle} numberOfLines={1}>{topic.title}</Text>
          <View style={s.groupRow}>
            <Text style={s.groupNote} numberOfLines={2}>{`${mine ? say("youreIn") + " " : ""}${weekFormingLine(language, count)}`}</Text>
            <View style={s.groupButton}><Text style={s.groupButtonText}>{say(mine ? "open" : "joinFirst")}</Text></View>
          </View>
        </View>
      </WeekArt>
    </Pressable>
  );
}

function Section({ label, hint, link, onLink, children }: {
  label: string; hint?: string; link: string; onLink: () => void; children: ReactNode;
}) {
  return (
    <View style={{ gap: 14, marginTop: 14 }}>
      <View style={s.head}>
        <Text style={s.label} numberOfLines={1}>{label.toUpperCase()}</Text>
        {/* The explanation is set smaller where a language's words are long;
            it is never cut off. */}
        {hint
          ? <OneLine text={`·  ${hint}`} style={s.hint} size={13} spacing={0} smallest={9.5} letter={WORD_LETTERS} hideIfCramped />
          : <View style={{ flex: 1 }} />}
        <Pressable accessibilityRole="link" onPress={onLink} hitSlop={10}>
          <Text style={s.link}>{`${link} ›`}</Text>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

function Bubble({ label, dot = false, dashed = false, onPress, children }: {
  label: string; dot?: boolean; dashed?: boolean; onPress: () => void; children: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={s.bubble}>
      <View style={[s.ring, dashed && s.dashed]}>
        {children}
        {dot && <View style={s.dot} />}
      </View>
      <Text style={s.bubbleText} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8 },
  label: { color: colors.goldInk, fontSize: 12, letterSpacing: 1.8, fontWeight: "600" },
  hint: { color: colors.muted, fontSize: 13 },
  link: { color: "#E6CE99", fontSize: 14 },
  people: { flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap", paddingVertical: 2 },
  bubble: { alignItems: "center", gap: 5, width: 60 },
  ring: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderColor: colors.gold, alignItems: "center", justifyContent: "center", backgroundColor: "#2A221B" },
  dashed: { borderStyle: "dashed" },
  dot: { position: "absolute", right: -1, top: -1, width: 14, height: 14, borderRadius: 7, backgroundColor: "#F1E4CB", borderWidth: 2, borderColor: colors.paper },
  bubbleText: { color: colors.muted, fontSize: 12 },
  emptyPeople: { flex: 1, color: colors.muted, fontSize: 14, lineHeight: 20 },
  candles: { flexDirection: "row", gap: 3, alignItems: "center" },
  candle: { width: 4, height: 17, borderRadius: 2, backgroundColor: "#F1E4CB" },
  candleOff: { opacity: 0.25 },
  groupCard: { borderRadius: 22, overflow: "hidden", borderWidth: 1, borderColor: "#C9A45C88" },
  groupMine: { backgroundColor: "#3A2817", padding: 18, gap: 10 },
  groupArt: { height: 164, justifyContent: "flex-end" },
  // Dark enough for the words, light enough that the church shows through.
  groupVeil: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14, gap: 4, backgroundColor: "#1B1612C8" },
  groupEyebrow: { color: colors.goldInk, fontSize: 11, letterSpacing: 1.7, fontWeight: "600" },
  groupTitle: { color: "#FFF8E9", fontSize: 24, lineHeight: 29, fontFamily: serif },
  groupQuestion: { color: "#FFF8E9", fontSize: 19, lineHeight: 24, fontFamily: serif },
  groupRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  groupNote: { flex: 1, color: "#D8CCB8", fontSize: 13.5, lineHeight: 18 },
  groupButton: { backgroundColor: "#F1E4CB", borderRadius: 18, paddingHorizontal: 18, minHeight: 38, justifyContent: "center" },
  groupButtonText: { color: "#1B1612", fontWeight: "600", fontSize: 14.5 },
  candlesRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  bigCandle: { width: 4.5, height: 18, borderRadius: 2.5, backgroundColor: "#F1E4CB" },
  list: { borderRadius: 20, borderWidth: 1, borderColor: "#C9A45C33", backgroundColor: "#2A221B" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14, paddingHorizontal: 15 },
  rowLine: { borderTopWidth: 1, borderColor: "#F4EBDA1A" },
  date: { width: 48, alignItems: "center", borderRadius: 12, backgroundColor: "#3A2817", paddingVertical: 5 },
  dateToday: { backgroundColor: "#F1E4CB" },
  dateTodayText: { color: "#1B1612" },
  dateDay: { color: colors.goldInk, fontSize: 10, letterSpacing: 1 },
  dateNum: { color: colors.ink, fontSize: 18, fontWeight: "600" },
  rowTitle: { color: colors.ink, fontSize: 16 },
  rowNote: { color: colors.muted, fontSize: 13 },
  going: { borderRadius: 16, borderWidth: 1, borderColor: "#C9A45C99", paddingHorizontal: 12, minHeight: 34, justifyContent: "center" },
  goingText: { color: "#F1E4CB", fontSize: 13.5, fontWeight: "600" },
  check: { width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: "#C9A45C66", alignItems: "center", justifyContent: "center" },
  live: { borderRadius: 10, backgroundColor: "#E6CE99", paddingHorizontal: 8, paddingVertical: 4 },
  liveText: { color: "#1B1612", fontSize: 10.5, fontWeight: "700", letterSpacing: 0.8 },
  discussion: { flexDirection: "row", alignItems: "center", gap: 14, padding: 10, paddingRight: 16, borderRadius: 20, borderWidth: 1, borderColor: "#C9A45C40", backgroundColor: "#2A221B" },
  thumb: { width: 50, height: 50, borderRadius: 13 },
});
