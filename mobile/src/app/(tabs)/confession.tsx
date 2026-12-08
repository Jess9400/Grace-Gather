import { useInterfaceCopy } from "../../lib/use-interface-copy";
import { StatusBar } from "expo-status-bar";
import PrivateThankYouHeart from "../../components/PrivateThankYouHeart";
import { useReducedMotion } from "../../lib/use-reduced-motion";
import { useCallback, useEffect, useState } from "react";
import {
  useFocusEffect,
  useNavigation,
  useLocalSearchParams,
  router,
} from "expo-router";
import {
  Text,
  View,
  Pressable,
  StyleSheet,
  Platform,
  Alert,
  ActivityIndicator,
  AppState,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useApp } from "../../lib/state";
import { roomCopy } from "../../lib/burden-copy";
import { copy } from "../../lib/content";
import { isProtestant } from "../../lib/church-calendar";
import { backend } from "../../lib/backend";
import { confessionAPI, type Confession, type ThankYouReview } from "../../lib/confession";
import { confessionReviewNote } from "../../lib/confession-review";
import { refreshPrayerBadges } from "../../lib/notification-counts";
import { confessionAudioMessage } from "../../lib/confession-audio-copy";
import { removeAudio } from "../../lib/storage";
import {
  Screen,
  SurfaceTheme,
  Card,
  Button,
  Body,
  Field,
  Notice,
  Row,
  Chip,
  colors,
  s as sharedStyles,
} from "../../components/community-ui";
import {
  Disclosure,
  TextAction,
} from "../../components/CommunityControls";
import { ActivityRow } from "../../components/ActivityRow";
import ActionOptions, { type ActionOption } from "../../components/ActionOptions";
import CategoryTag from "../../components/CategoryTag";
import { Pagination, usePagination } from "../../components/Pagination";
import { designCopy } from "../../lib/design-copy";
import { jc } from "../../lib/journal-copy";
import { journalReturnId } from "../../lib/journal-navigation";
import Recorder from "../../components/Recorder";
import AudioPlayback from "../../components/AudioPlayback";
import ConfessionAudio from "../../components/ConfessionAudio";
import { ConfessionLattice } from "../../components/ConfessionArrival";
import { confessionColors as room } from "../../lib/confession-theme";
import { communityCopy } from "../../lib/community-copy";
import PreviewDialog from "../../components/PreviewDialog";
import ComfortFriendRequest from "../../components/ComfortFriendRequest";
import CommunityAIPermission from "../../components/CommunityAIPermission";
import SafetyFooter from "../../components/SafetyFooter";
import { needsPriorityReview } from "../../lib/urgent-review";
import { safetyCopy } from "../../lib/safety-copy";
import {
  SafetyReviewUnavailable,
  useSafetyReviewIds,
} from "../../components/SafetyReviewBadge";
type Page =
  "room" | "share" | "list" | "mine" | "detail" | "success" | "review";
const MINE_PAGE_SIZE = 6;
const THANK_NOTE_LIMIT = 240;
const themes = [
    "loneliness",
    "regret",
    "grief",
    "fear",
    "relationships",
    "faith",
    "other",
  ],
  responses = ["listen", "encouragement", "prayer"];
const reviewMessages = {
  en: {
    self: "Another moderator must review your own submission.",
    forbidden:
      "This account cannot moderate. Sign in with an authorized moderator account.",
    note: "To keep it hidden, write a short reason (at least 5 characters).",
    noteLabel: "Review note (optional to approve, needed to keep hidden)",
    approved: "Approved and shared.",
    rejected: "Kept hidden. It is off the review list.",
  },
  pt: {
    self: "Outro moderador precisa revisar seu próprio envio.",
    forbidden:
      "Esta conta não pode moderar. Entre com uma conta de moderador autorizada.",
    note: "Para manter oculto, escreva um motivo curto (pelo menos 5 caracteres).",
    noteLabel:
      "Nota da revisão (opcional para aprovar, necessária para manter oculto)",
    approved: "Aprovado e compartilhado.",
    rejected: "Mantido oculto. Saiu da lista de revisão.",
  },
  es: {
    self: "Otro moderador debe revisar tu propio envío.",
    forbidden:
      "Esta cuenta no puede moderar. Inicia sesión con una cuenta de moderador autorizada.",
    note: "Para mantenerlo oculto, escribe un motivo breve (al menos 5 caracteres).",
    noteLabel:
      "Nota de revisión (opcional al aprobar, necesaria para mantener oculto)",
    approved: "Aprobado y compartido.",
    rejected: "Se mantiene oculto. Ya no está en la lista de revisión.",
  },
  ru: {
    self: "Ваше сообщение должен проверить другой модератор.",
    forbidden:
      "У этого аккаунта нет доступа к модерации. Войдите как модератор.",
    note: "Чтобы скрыть сообщение, коротко напишите причину (не меньше 5 символов).",
    noteLabel:
      "Заметка о проверке (для одобрения необязательна, чтобы скрыть — нужна)",
    approved: "Одобрено и опубликовано.",
    rejected: "Скрыто. Сообщение убрано из списка проверки.",
  },
};
const reviewedElsewhere = {
  en: "Another moderator already reviewed this item. The list has been refreshed.",
  pt: "Outro moderador já revisou este item. A lista foi atualizada.",
  es: "Otro moderador ya revisó este elemento. La lista se ha actualizado.",
  ru: "Другой модератор уже проверил эту запись. Список обновлён.",
};
const safetyReviewCopy = {
  en: {
    priority: "Safety flag or report · review first",
    guide: "How to review a safety concern",
    steps:
      "1. Read or listen to the whole submission. A flag can be wrong.\n2. If an appropriate way to contact the person is available, encourage them to contact local emergency services or someone they trust.\n3. If you have a credible reason to think someone is in immediate danger, contact the appropriate local emergency service and share only relevant information already available to you.\n4. Record your decision briefly without copying private details. Never promise immediate help or automatically contact authorities based on an AI flag.",
    limits:
      "Private journals are not monitored. Alerts can be missed or delayed. Ask another moderator to review your own submission.",
  },
  pt: {
    priority: "Alerta ou denúncia de segurança · revise primeiro",
    guide: "Como revisar uma situação de segurança",
    steps:
      "1. Leia ou ouça todo o envio. Um alerta pode estar errado.\n2. Se houver uma forma adequada de falar com a pessoa, incentive-a a procurar a emergência local ou alguém de confiança.\n3. Se houver motivo confiável para acreditar que alguém corre perigo imediato, contate o serviço de emergência local apropriado e compartilhe apenas informações relevantes já disponíveis.\n4. Registre a decisão brevemente sem copiar detalhes privados. Não prometa ajuda imediata nem contate autoridades automaticamente por causa de um alerta de IA.",
    limits:
      "Diários privados não são monitorados. Alertas podem falhar ou atrasar. Peça a outro moderador para revisar seu próprio envio.",
  },
  es: {
    priority: "Aviso o denuncia de seguridad · revisar primero",
    guide: "Cómo revisar una situación de seguridad",
    steps:
      "1. Lee o escucha todo el envío. Un aviso puede ser incorrecto.\n2. Si existe una forma adecuada de contactar a la persona, anímala a contactar con emergencias locales o alguien de confianza.\n3. Si existe una razón creíble para creer que hay peligro inmediato, contacta con el servicio de emergencias apropiado y comparte solo la información relevante que ya tengas.\n4. Registra tu decisión brevemente sin copiar detalles privados. No prometas ayuda inmediata ni contactes automáticamente a las autoridades por un aviso de IA.",
    limits:
      "Los diarios privados no se supervisan. Las alertas pueden fallar o retrasarse. Pide a otro moderador que revise tu propio envío.",
  },
  ru: {
    priority: "Сигнал или жалоба · проверьте в первую очередь",
    guide: "Как проверять тревожные сигналы и жалобы",
    steps:
      "1. Прочитайте или прослушайте сообщение целиком. Сигнал может быть ошибочным.\n2. Если есть подходящий способ связаться с человеком, предложите ему обратиться в местную экстренную службу или к тому, кому он доверяет.\n3. Если есть веские основания полагать, что человеку угрожает непосредственная опасность, свяжитесь с соответствующей местной экстренной службой и сообщите только те необходимые сведения, которые у вас уже есть.\n4. Кратко запишите решение, не копируя личные сведения. Не обещайте немедленной помощи и не обращайтесь к властям автоматически из-за сигнала ИИ.",
    limits:
      "Личные дневники не отслеживаются. Уведомления могут не прийти или задержаться. Попросите другого модератора проверить ваше сообщение.",
  },
};
const confessionAICopy = {
  en: {
    text: "I agree to send my words to an external AI service for a safety check.",
    audio:
      "I agree to send my words and recording to an external AI service for a safety check. Audio will be transcribed.",
    more: "How AI review works",
    less: "Hide AI review details",
    details:
      "With Community AI enabled, your submission is sent to Alibaba Cloud for a safety check and may be checked again later. Without permission, or if the check is uncertain, a moderator reviews it.",
    pending:
      "Your submission was sent. Check your submissions for the latest status.",
    permissionFailed:
      "Couldn’t check your AI setting. Please try again; your draft is still here.",
    permissionPrompt: "Allow Community AI for faster safety checks",
  },
  pt: {
    text: "Concordo em enviar minhas palavras a um serviço externo de IA para uma verificação de segurança.",
    audio:
      "Concordo em enviar minhas palavras e gravação a um serviço externo de IA para uma verificação de segurança. O áudio será transcrito.",
    more: "Como funciona a revisão por IA",
    less: "Ocultar detalhes da revisão por IA",
    details:
      "Com a IA da comunidade ativada, seu envio é encaminhado à Alibaba Cloud para uma verificação de segurança e poderá ser verificado novamente depois. Sem sua permissão, ou se houver dúvida, um moderador fará a revisão.",
    pending:
      "Seu envio foi recebido. Veja o status mais recente nos seus envios.",
    permissionFailed:
      "Não foi possível verificar sua escolha sobre IA. Tente novamente; seu rascunho continua aqui.",
    permissionPrompt:
      "Permita a IA da comunidade para verificações de segurança mais rápidas",
  },
  es: {
    text: "Acepto enviar mis palabras a un servicio externo de IA para una revisión de seguridad.",
    audio:
      "Acepto enviar mis palabras y grabación a un servicio externo de IA para una revisión de seguridad. El audio se transcribirá.",
    more: "Cómo funciona la revisión con IA",
    less: "Ocultar detalles de la revisión con IA",
    details:
      "Con la IA de la comunidad activada, tu envío se comparte con Alibaba Cloud para una revisión de seguridad y puede revisarse de nuevo más adelante. Sin permiso, o si hay dudas, lo revisará un moderador.",
    pending:
      "Tu envío se recibió. Consulta su estado más reciente en tus envíos.",
    permissionFailed:
      "No se pudo comprobar tu elección sobre IA. Inténtalo de nuevo; tu borrador sigue aquí.",
    permissionPrompt:
      "Permite la IA de la comunidad para revisiones de seguridad más rápidas",
  },
  ru: {
    text: "Даю согласие отправить свои слова внешнему сервису ИИ для проверки безопасности.",
    audio:
      "Даю согласие отправить свои слова и запись внешнему сервису ИИ для проверки безопасности. Аудио будет расшифровано.",
    more: "Как устроена проверка с помощью ИИ",
    less: "Скрыть подробности о проверке",
    details:
      "Если включена помощь ИИ в сообществе, ваше сообщение отправляется в Alibaba Cloud для проверки безопасности и позже может быть проверено ещё раз. Если разрешения нет или результат вызывает сомнения, сообщение проверит модератор.",
    pending:
      "Ваше сообщение отправлено. Что с ним сейчас, можно посмотреть в разделе «Мои исповеди и ответы».",
    permissionFailed:
      "Не удалось проверить настройки ИИ. Попробуйте ещё раз — ваш черновик никуда не делся.",
    permissionPrompt:
      "Разрешите помощь ИИ в сообществе, чтобы проверка шла быстрее",
  },
};

function AIReviewConsent({
  language,
  checked,
  onToggle,
  hasAudio = false,
}: {
  language: keyof typeof confessionAICopy;
  checked: boolean;
  onToggle: () => void;
  hasAudio?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const content = confessionAICopy[language];
  const label = hasAudio ? content.audio : content.text;
  return (
    <View>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked }}
        onPress={onToggle}
        style={s.check}
      >
        <Ionicons
          name={checked ? "checkbox" : "square-outline"}
          size={25}
          color={room.ink}
          accessible={false}
        />
        <Text style={s.consent}>{label}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded(!expanded)}
        style={s.aiDetailsButton}
      >
        <Text style={s.aiDetailsLink}>
          {expanded ? content.less : content.more}
        </Text>
      </Pressable>
      {expanded && <Text style={s.aiDetails}>{content.details}</Text>}
    </View>
  );
}
export default function ConfessionRoom() {
  const tr = useInterfaceCopy();
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const { profile, entries } = useApp(),
    language = profile.language,
    protestant = isProtestant(profile),
    t = (key: string) => roomCopy(language, key, protestant);
  const navigation = useNavigation();
  const { view, item, returnEntry, privateThanks } = useLocalSearchParams<{
    view?: string;
    item?: string;
    returnEntry?: string;
    privateThanks?: string;
  }>();
  const reducedMotion = useReducedMotion();
  const [thankYouHeart, setThankYouHeart] = useState<string>();
  const dismissThankYouHeart = useCallback(() => setThankYouHeart(undefined), []);
  const journalReturn = journalReturnId(returnEntry, entries);
  const d = (key: Parameters<typeof designCopy>[1]) =>
    designCopy(language, key);
  const [themeOpen, setThemeOpen] = useState(false),
    [responseOpen, setResponseOpen] = useState(false);
  const [audioOpen, setAudioOpen] = useState(false);
  const [replyAudioOpen, setReplyAudioOpen] = useState(false);
  const [replyAudio, setReplyAudio] = useState<string>();
  const [replyPreview, setReplyPreview] = useState("");
  const comfortPreviewTitle = {
    en: "Preview your comfort",
    pt: "Confira sua mensagem de acolhimento",
    es: "Revisa tu mensaje de apoyo",
    ru: "Прослушайте слова поддержки",
  }[language];
  const comfortAudience = {
    en: "Your reply is shared with the person you are comforting after review.",
    pt: "Depois da revisão, sua resposta será compartilhada com a pessoa que você está acolhendo.",
    es: "Tras la revisión, tu respuesta se comparte con la persona a la que estás apoyando.",
    ru: "После проверки ваш ответ будет доступен человеку, которого вы поддерживаете.",
  }[language];
  const [preview, setPreview] = useState("");
  const [communityPrompt, setCommunityPrompt] = useState<
    "share" | "reply" | null
  >(null);
  const [checkingAI, setCheckingAI] = useState(false);
  const [page, setPage] = useState<Page>("room"),
    [body, setBody] = useState(""),
    [theme, setTheme] = useState(""),
    [responseType, setResponseType] = useState("listen"),
    [consent, setConsent] = useState(false),
    [audienceDetailsOpen, setAudienceDetailsOpen] = useState(false),
    [audio, setAudio] = useState<string>(),
    [aiModerationConsent, setAIModerationConsent] = useState(false),
    [replyAIConsent, setReplyAIConsent] = useState(false),
    [recording, setRecording] = useState(false),
    [textInstead, setTextInstead] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [items, setItems] = useState<Confession[]>([]),
    // A message tied to one review card (id), or a confirmation after a decision (no id).
    [reviewHint, setReviewHint] = useState({ id: "", text: "" }),
    [reviewReports, setReviewReports] = useState<
      NonNullable<import("../../lib/confession").ConfessionResult["reports"]>
    >([]),
    [reserved, setReserved] = useState<Confession[]>([]),
    [detail, setDetail] = useState<Confession | null>(null),
    [reply, setReply] = useState<Confession | null>(null),
    [original, setOriginal] = useState<Confession | null>(null),
    [thanksDraft, setThanksDraft] = useState(""),
    [thanksOpen, setThanksOpen] = useState(false),
    [thanksNotes, setThanksNotes] = useState<ThankYouReview[]>([]),
    [draft, setDraft] = useState(""),
    [report, setReport] = useState<string | null>(null),
    [blockTarget, setBlockTarget] = useState<string | null>(null),
    [notes, setNotes] = useState<Record<string, string>>({}),
    [success, setSuccess] = useState("share"),
    [successItem, setSuccessItem] = useState<Confession | null>(null),
    [support, setSupport] = useState(false);
  const mineRows = page === "mine" ? items : [];
  const sharedPagination = usePagination(mineRows.filter((entry) => entry.kind === "confession"), MINE_PAGE_SIZE);
  const offeredPagination = usePagination(mineRows.filter((entry) => entry.kind === "reply"), MINE_PAGE_SIZE);
  const whatIShared = {
    en: "What I shared",
    pt: "O que compartilhei",
    es: "Lo que compartí",
    ru: "Мои сообщения",
  }[language];
  const comfortIOffered = {
    en: "Comfort I offered",
    pt: "Conforto que ofereci",
    es: "Consuelo que ofrecí",
    ru: "Мои слова поддержки",
  }[language];
  const comfortReceived = {
    en: "Comfort received",
    pt: "Conforto recebido",
    es: "Consuelo recibido",
    ru: "Полученная поддержка",
  }[language];
  const whatTheyShared = {
    en: "What they shared",
    pt: "O que a pessoa compartilhou",
    es: "Lo que compartió la persona",
    ru: "Чем поделился собеседник",
  }[language];
  const successId = successItem?.id;
  const { ids: priorityIds, failed: priorityFailed } = useSafetyReviewIds(
    "confessions",
    page === "review",
  );
  const successStatus = successItem?.status;
  useEffect(() => {
    if (page !== "success" || !successId || successStatus !== "pending") return;
    const id = successId;
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout>;
    async function checkStatus() {
      try {
        const result = await confessionAPI("read", { id });
        if (cancelled) return;
        if (result.item && result.item.status !== "pending") {
          setSuccessItem((current) =>
            current?.id === id ? result.item : current,
          );
          return;
        }
      } catch {
        // The saved submission remains available in My confessions.
      }
      if (!cancelled && ++attempts < 12) timer = setTimeout(checkStatus, 5000);
    }
    timer = setTimeout(checkStatus, 1500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [page, successId, successStatus]);
  useFocusEffect(
    useCallback(
      () => () => {
        (
          navigation.setParams as unknown as (params: {
            returnEntry?: string;
          }) => void
        )({ returnEntry: undefined });
      },
      [navigation],
    ),
  );
  function startSharing() {
    setPage("share");
    setAudioOpen(false);
  }
  useEffect(() => {
    navigation.setOptions({
      tabBarHideOnKeyboard: page === "share",
      // Sharing keeps the room's own colours; every other page uses the
      // espresso tab bar the rest of the church uses.
      tabBarStyle:
        page === "share"
          ? { backgroundColor: room.background, borderTopColor: room.line }
          : { backgroundColor: colors.night, borderTopColor: "#FFFFFF14" },
      tabBarActiveTintColor: page === "share" ? room.accent : "#FFF8E9",
      tabBarInactiveTintColor: page === "share" ? room.muted : "#CFC3B1",
    });
  }, [navigation, page]);
  useEffect(() => {
    if (view !== "review") return;
    let active = true;
    // The API verifies moderator authorization; the account link is only navigation.
    void confessionAPI("queue", { language })
      .then((result) => {
        if (!active) return;
        setError("");
        setItems(result.items);
        setReviewReports(result.reports || []);
        setThanksNotes(result.thanksNotes ?? []);
        setReserved([]);
        setReport(null);
        setPage("review");
      })
      .catch(() => {
        if (active) setError(copy(language, "cError"));
      })
      .finally(() => {
        if (active) {
          router.setParams({ view: "" });
        }
      });
    return () => {
      active = false;
    };
  }, [view, language]);
  useEffect(() => {
    if (page !== "review" || busy) return;
    let active = true;
    let pending = false;
    const refresh = () => {
      if (pending || AppState.currentState !== "active") return;
      pending = true;
      void confessionAPI("queue", { language })
        .then((result) => {
          if (active) {
            setItems(result.items);
            setReviewReports(result.reports || []);
            setThanksNotes(result.thanksNotes ?? []);
          }
        })
        .catch(() => {
          /* Keep the last list and the manual refresh control. */
        })
        .finally(() => {
          pending = false;
        });
    };
    const timer = setInterval(refresh, 10000);
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      listener.remove();
    };
  }, [page, language, busy]);
  async function run(fn: () => Promise<void>) {
    if (busy || recording || (view === "review" && page !== "review")) return;
    setBusy(true);
    setNeedsSignIn(false);
    setError("");
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg === "sign_in_required" || msg === "unauthorized") {
        setNeedsSignIn(true);
        setError(
          tr(
            "Sign in to offer comfort or share a confession. Your draft stays here.",
          ),
        );
        return;
      }
      if (page === "review" && (msg === "self_review" || msg === "forbidden")) {
        setError(
          reviewMessages[language][
            msg === "self_review" ? "self" : "forbidden"
          ],
        );
        return;
      }
      if (page === "review" && msg === "already_reviewed") {
        try {
          await load("review");
        } catch {
          /* A manual refresh remains available. */
        }
        setError(reviewedElsewhere[language]);
        return;
      }
      setError(
        confessionAudioMessage(language, msg) ??
          t(
            !backend
              ? "cOffline"
              : ["not_available", "not_found"].includes(msg)
                ? "cUnavailable"
                : "cError",
          ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function load(next: "list" | "mine" | "review") {
    const r = await confessionAPI(next === "review" ? "queue" : next, {
      language,
    });
    setItems(r.items);
    setReviewReports(next === "review" ? r.reports || [] : []);
    setThanksNotes(next === "review" ? r.thanksNotes ?? [] : []);
    setThanksOpen(false);
    setReserved(r.reserved || []);
    setPage(next);
    setReport(null);
    setBlockTarget(null);
  }
  useFocusEffect(useCallback(() => {
    if (page !== "mine" && page !== "list") return;
    let active = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const result = await confessionAPI(page, { language });
        if (active) { setItems(result.items); setReserved(result.reserved || []); }
      } catch {
        // Keep the last loaded list and its manual Retry control on a network error.
      } finally { pending = false; }
    }
    void refresh();
    const timer = setInterval(refresh, 10000);
    const foreground = AppState.addEventListener("change", state => {
      if (state === "active") void refresh();
    });
    return () => { active = false; clearInterval(timer); foreground.remove(); };
  }, [page, language]));
  // "Offer comfort" opens its page at once and fills it when the list
  // arrives, so the tap is answered straight away. If the list cannot be
  // fetched, the room comes back with the reason.
  function offerComfort() {
    if (busy || recording || view === "review") return;
    setItems([]);
    setReserved([]);
    setReport(null);
    setPage("list");
    void run(async () => {
      try {
        await load("list");
      } catch (e) {
        setPage("room");
        throw e;
      }
    });
  }
  useEffect(() => {
    if (view !== "comfort") return;
    router.setParams({ view: "" });
    void Promise.resolve().then(offerComfort);
    // Triggered by the explicit journal action; normal room navigation is unchanged.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => {
    if (view !== "mine") return;
    router.setParams({ view: "" });
    void Promise.resolve().then(() => run(() => load("mine")));
    // Load only in response to the explicit notification link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => {
    if (view !== "detail" || !item) return;
    router.setParams({ view: "", item: "", privateThanks: "" });
    void Promise.resolve().then(() => run(() => open(item, false, privateThanks)));
    // The backend verifies that this account is allowed to read the item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, item, privateThanks]);
  async function open(id: string, claim = false, thanksNotice?: string) {
    const r = await confessionAPI(claim ? "open" : "read", { id });
    if (detail?.id !== id) {
      if (replyAudio) await removeAudio(replyAudio).catch(() => {});
      setReplyAudio(undefined);
      setReplyAudioOpen(false);
      setReplyPreview("");
      setDraft("");
      setReplyAIConsent(false);
      setThanksDraft("");
    }
    setThanksOpen(false);
    setDetail(r.item);
    setReply(r.reply);
    setOriginal(r.original ?? null);
    const thankYou = r.item?.mine && r.item.kind === "reply" && r.item.thanked && typeof thanksNotice === "string"
      ? thanksNotice : undefined;
    setThankYouHeart(thankYou);
    if (thankYou && backend) {
      void Promise.resolve(backend.rpc("activity_mark_read", { p_id: thankYou }))
        .then(({ error }) => { if (!error) refreshPrayerBadges(); })
        .catch(() => {});
    }
    setPage("detail");
    setReport(null);
    setBlockTarget(null);
  }
  const fingerprint = JSON.stringify([
    body,
    audio,
    aiModerationConsent,
    theme,
    responseType,
    consent,
  ]);
  const replyFingerprint = JSON.stringify([
    detail?.id,
    draft,
    replyAudio,
    replyAIConsent,
  ]);
  async function sendComfort() {
    if (!detail || replyPreview !== replyFingerprint) return;
    if (!replyAudio && draft.trim().length < 3) {
      setError(t("cNeed"));
      return;
    }
    const r = await confessionAPI(
      "reply",
      {
        id: detail.id,
        body: draft,
        theme: detail.theme,
        responseType: detail.responseType,
        language: detail.language,
        consent: true,
        aiModerationConsent: replyAIConsent ? "confession-ai-2026-11-16" : null,
        audioModerationConsent:
          replyAudio && replyAIConsent
            ? "confession-audio-ai-2026-11-16"
            : null,
      },
      replyAudio,
    );
    if (replyAudio) await removeAudio(replyAudio).catch(() => {});
    setReplyAudio(undefined);
    setReplyAudioOpen(false);
    setReplyPreview("");
    setDraft("");
    setReplyAIConsent(false);
    setError("");
    setSuccess("reply");
    setSuccessItem(r.item);
    setSupport(r.supportSuggested);
    setPage("success");
  }
  async function toggleAIReview(target: "share" | "reply") {
    const checked = target === "share" ? aiModerationConsent : replyAIConsent;
    const setChecked =
      target === "share" ? setAIModerationConsent : setReplyAIConsent;
    if (checked) {
      setChecked(false);
      return;
    }
    if (checkingAI) return;
    setCheckingAI(true);
    setError("");
    try {
      if (!backend) throw Error("unavailable");
      const result = await backend.rpc("ai_community_permission");
      if (result.error) throw result.error;
      if (result.data === true) setChecked(true);
      else setCommunityPrompt(target);
    } catch {
      setError(confessionAICopy[language].permissionFailed);
    } finally {
      setCheckingAI(false);
    }
  }
  async function share() {
    if (preview !== fingerprint) return;
    if (!theme) {
      setError(communityCopy(language, "needConfessionTheme"));
      return;
    }
    if ((!body.trim() && !audio) || !consent) {
      setError(t("cNeed"));
      return;
    }
    const r = await confessionAPI(
      "share",
      {
        body,
        theme,
        responseType,
        language,
        consent,
        aiModerationConsent: aiModerationConsent
          ? "confession-ai-2026-11-16"
          : null,
        audioModerationConsent:
          audio && aiModerationConsent
            ? "confession-audio-ai-2026-11-16"
            : null,
      },
      audio,
    );
    // Publication succeeded: local cleanup must not turn success into an error.
    if (audio) await removeAudio(audio).catch(() => {});
    setAudio(undefined);
    setAIModerationConsent(false);
    setBody("");
    setTheme("");
    setConsent(false);
    setPreview("");
    setSuccess("share");
    setSuccessItem(r.item);
    setSupport(r.supportSuggested);
    setPage("success");
  }
  const actionsDisabled = busy || (view === "review" && page !== "review") || recording;
  const btn = (key: string, onPress: () => void, quiet = false) => (
    <Button
      title={t(key)}
      disabled={actionsDisabled}
      onPress={onPress}
      secondary={quiet}
    />
  );
  const statusLabel = (x: Confession) => t(
    x.status === "pending"
      ? x.kind === "reply" ? "cReplyPending" : "cPending"
      : x.status === "reported" ? "cReported"
      : x.status === "rejected" ? "cRejected"
      : x.closed ? "cClosed" : "cApproved",
  );
  const status = (x: Confession) => <Text style={s.status}>{statusLabel(x)}</Text>;
  const meta = (x: Pick<Confession, "theme" | "responseType">) => (
    <View style={s.tags}>
      <CategoryTag label={t("c_" + x.theme)} />
      <CategoryTag label={t("c_" + x.responseType)} />
    </View>
  );
  const card = (x: Confession) => (
    <Card>
      {meta(x)}
      {!!x.body && (
        <Text selectable style={s.confession}>
          {x.body}
        </Text>
      )}
      {x.hasAudio && <ConfessionAudio id={x.id} language={language} />}
      <View>{status(x)}</View>
      {page === "review" && (
        <Body small>
          {priorityIds.includes(x.id) || needsPriorityReview(x, reviewReports)
            ? safetyReviewCopy[language].priority
            : x.signals?.join(" · ") || "Routine review"}
        </Body>
      )}
    </Card>
  );
  const detailCard = (x: Confession) => (
    <View style={s.detailCard}>
      <ActivityRow
        icon={x.hasAudio ? "mic-outline" : x.kind === "reply" ? "heart-outline" : "document-text-outline"}
        title={t("c_" + x.theme)}
        eyebrow={x.status === "pending" ? t("cInReview") : statusLabel(x)}
        detail={t("c_" + x.responseType)}
      />
      {(!!x.body || x.hasAudio) && (
        <View style={s.detailBody}>
          {!!x.body && <Text selectable style={s.detailText}>{x.body}</Text>}
          {x.hasAudio && <ConfessionAudio id={x.id} language={language} />}
        </View>
      )}
    </View>
  );
  function remove() {
    const action = () =>
      void run(async () => {
        await confessionAPI("delete", { id: detail!.id });
        await load("mine");
      });
    if (Platform.OS === "web") {
      if (window.confirm(t("cDeleteConfirm"))) action();
    } else
      Alert.alert(t("cDelete"), t("cDeleteConfirm"), [
        { text: t("cancel"), style: "cancel" },
        { text: t("cDelete"), style: "destructive", onPress: action },
      ]);
  }
  const ownBurden = page === "detail" && detail?.mine && detail.kind === "confession";
  const burdenActions: ActionOption[] = [];
  if (ownBurden && detail) {
    if (reply?.status === "approved") {
      burdenActions.push(
        {
          title: t("cReport"),
          icon: "flag-outline",
          onPress: () => {
            setBlockTarget(null);
            setReport(reply.id);
          },
        },
        {
          title: t("cBlock"),
          icon: "ban-outline",
          destructive: true,
          onPress: () => {
            setReport(null);
            setBlockTarget(reply.id);
          },
        },
      );
    }
    if (!detail.closed) {
      burdenActions.push({
        title: t("cClose"),
        icon: "lock-closed-outline",
        destructive: true,
        confirmation: { message: communityCopy(language, "closeBurdenConfirmation"), cancelLabel: t("cancel") },
        onPress: () => void run(async () => {
          await confessionAPI("close", { id: detail.id });
          await open(detail.id);
        }),
      });
    }
    burdenActions.push({ title: t("cDelete"), icon: "trash-outline", destructive: true, onPress: remove });
  }
  const blockPrompt = blockTarget ? (
    <Card>
      <Body>
        {tr(
          "Block this person? You will no longer be matched in this room.",
        )}
      </Body>
      <Button
        title={tr("Block")}
        disabled={busy}
        onPress={() =>
          void run(async () => {
            const target = blockTarget;
            await confessionAPI("block", { id: target });
            setBlockTarget(null);
            if (!detail?.mine) {
              setDraft("");
              await load("list");
            }
            setError(t("cBlocked"));
          })
        }
      />
      <Button
        secondary
        title={tr("Cancel")}
        disabled={busy}
        onPress={() => setBlockTarget(null)}
      />
    </Card>
  ) : null;
  const reportPrompt = report ? (
    <Card>
      <Text style={s.subheading}>{t("cReportTitle")}</Text>
      {["unkind", "pressure", "danger", "privacy", "other"].map(
        (k) => (
          <Button
            key={k}
            secondary
            title={t("c_" + k)}
            onPress={() =>
              void run(async () => {
                await confessionAPI("report", {
                  id: report,
                  reason: k,
                });
                await load("mine");
                setError(t("cReported"));
              })
            }
          />
        ),
      )}
      <Button
        secondary
        title={t("cancel")}
        onPress={() => setReport(null)}
      />
    </Card>
  ) : null;
  return (
    <>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        <SurfaceTheme palette={page === "share" ? room : null}>
          <Screen
            quiet={page === "share"}
            keyboardAware={page === "share"}
            place={page === "room" ? "confession" : undefined}
          >
            {page !== "room" && (
              <TextAction
                title={t("cBack")}
                icon="arrow-back"
                disabled={busy || view === "review" || recording}
                onPress={() => {
                  setPage("room");
                  setReport(null);
                  setBlockTarget(null);
                }}
              />
            )}
            {page === "room" && journalReturn && (
              <TextAction
                title={jc(language, "backToJournal")}
                icon="arrow-back"
                disabled={busy || recording}
                onPress={() => {
                  (
                    navigation.setParams as unknown as (params: {
                      returnEntry?: string;
                    }) => void
                  )({ returnEntry: undefined });
                  router.push({
                    pathname: "/entry/[id]",
                    params: { id: journalReturn },
                  });
                }}
              />
            )}
            {!backend && (
              <Text style={[s.note, page === "share" && { color: room.muted }]}>
                {t("cOffline")}
              </Text>
            )}
            {!!error &&
              preview !== fingerprint &&
              replyPreview !== replyFingerprint && <Notice text={error} />}
            {needsSignIn && (
              <Button
                title={tr("Sign in")}
                onPress={() => router.push("/sign-in")}
              />
            )}
            {(busy || view === "review") && page !== "share" && (
              <View
                accessibilityLiveRegion="polite"
                style={{ flexDirection: "row", gap: 10, alignItems: "center" }}
              >
                <ActivityIndicator size="small" color={colors.gold} />
                <Text style={s.note}>
                  {page === "list" ? tr("Loading the list…") : t("cLoading")}
                </Text>
              </View>
            )}
            {page === "room" && (
              <>
                <View style={{ gap: 10, paddingTop: 4, paddingBottom: 8 }}>
                  <Text accessibilityRole="header" style={s.title}>
                    {t("confession")}
                  </Text>
                  <Body>{d("confessionIntro")}</Body>
                </View>
                <View style={s.activityList}>
                  <ActivityRow
                    title={t(body.trim() || audio ? "cReturnDraft" : "cShare")}
                    detail={d("shareHint")}
                    icon="create-outline"
                    disabled={busy || view === "review" || recording}
                    onPress={startSharing}
                  />
                  <ActivityRow
                    title={t("cOffer")}
                    detail={d("comfortHint")}
                    icon="ear-outline"
                    disabled={busy || view === "review" || recording}
                    onPress={offerComfort}
                  />
                  <ActivityRow
                    title={t("cMine")}
                    icon="mail-open-outline"
                    disabled={busy || view === "review" || recording}
                    onPress={() => void run(() => load("mine"))}
                  />
                </View>
                <View style={{ marginTop: 12, gap: 4 }}>
                  <Disclosure title={d("aboutSpace")}>
                    {!protestant && <Body small>{d("peerSupport")}</Body>}
                    <Body small>{t("cDisclaimer")}</Body>
                  </Disclosure>
                </View>
              </>
            )}
            {page === "share" && (
              <>
                <ConfessionLattice />
                <View style={{ gap: 10 }}>
                  <Text
                    accessibilityRole="header"
                    style={[s.title, { color: room.ink }]}
                  >
                    {tr("What’s weighing on your heart?")}
                  </Text>
                  <Body small>{d("audienceSummary")}</Body>
                  <Disclosure
                    title={t("cAudienceDetails")}
                    open={audienceDetailsOpen}
                    onToggle={() =>
                      setAudienceDetailsOpen(!audienceDetailsOpen)
                    }
                  >
                    <Body small>{t("cAudience")}</Body>
                    <Body small>{t("cOneReply")}</Body>
                    <Body small>
                      {communityCopy(language, "responseNotGuaranteed")}
                    </Body>
                  </Disclosure>
                </View>
                {preview !== fingerprint && (
                  <>
                    <View style={{ gap: 8 }}>
                      {Platform.OS !== "web" && !audio && !recording && (
                        <Row>
                          <Chip
                            compact
                            title={tr("Put it into words")}
                            selected={!audioOpen}
                            onPress={() => setAudioOpen(false)}
                          />
                          <Chip
                            compact
                            title={tr("Record instead")}
                            selected={audioOpen}
                            onPress={() => setAudioOpen(true)}
                          />
                        </Row>
                      )}
                      {(Platform.OS === "web" ||
                        (!audioOpen && !audio && !recording)) && (
                        <Field
                          label={t("cBody")}
                          hideLabel
                          value={body}
                          onChangeText={setBody}
                          multiline
                          maxLength={3000}
                          placeholder={tr("I’ve been carrying…")}
                          style={{
                            minHeight: 220,
                            lineHeight: 26,
                            borderRadius: 18,
                            borderColor: colors.line,
                          }}
                        />
                      )}
                      {Platform.OS !== "web" && (
                        <View>
                          {(audioOpen || recording || !!audio) && (
                            <>
                              <Body small>{t("cAudioNotice")}</Body>
                              <Recorder
                                language={language}
                                value={audio}
                                onChange={(value) => {
                                  setAudio(value);
                                  setAIModerationConsent(false);
                                }}
                                onBusyChange={setRecording}
                              />
                              {audio && (
                                <>
                                  <AudioPlayback
                                    id={audio}
                                    language={language}
                                  />
                                  <TextAction
                                    title={t("cTextInstead")}
                                    icon="create-outline"
                                    onPress={() => {
                                      void removeAudio(audio).then(() => {
                                        setAudio(undefined);
                                        setAIModerationConsent(false);
                                        setTextInstead(true);
                                        setAudioOpen(false);
                                      });
                                    }}
                                  />
                                </>
                              )}
                              {textInstead && (
                                <Body small>{t("cTextHelp")}</Body>
                              )}
                            </>
                          )}
                        </View>
                      )}
                    </View>
                    <View>
                      <Disclosure
                        title={t("cTheme")}
                        summary={
                          theme
                            ? t("c_" + theme)
                            : communityCopy(language, "chooseConfessionTheme")
                        }
                        open={themeOpen}
                        onToggle={() => setThemeOpen(!themeOpen)}
                      >
                        <Row>
                          {themes.map((k) => (
                            <Chip
                              compact
                              key={k}
                              title={t("c_" + k)}
                              selected={theme === k}
                              onPress={() => {
                                setTheme(k);
                                setThemeOpen(false);
                              }}
                            />
                          ))}
                        </Row>
                      </Disclosure>
                      <Disclosure
                        title={t("cResponse")}
                        summary={t("c_" + responseType)}
                        open={responseOpen}
                        onToggle={() => setResponseOpen(!responseOpen)}
                      >
                        <Row>
                          {responses.map((k) => (
                            <Chip
                              compact
                              key={k}
                              title={t("c_" + k)}
                              selected={responseType === k}
                              onPress={() => {
                                setResponseType(k);
                                setResponseOpen(false);
                              }}
                            />
                          ))}
                        </Row>
                      </Disclosure>
                    </View>
                    <View style={{ gap: 8 }}>
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityLabel={t("cConsent")}
                        accessibilityState={{ checked: consent }}
                        onPress={() => setConsent(!consent)}
                        style={s.check}
                      >
                        <Ionicons
                          name={consent ? "checkbox" : "square-outline"}
                          size={25}
                          color={room.ink}
                          accessible={false}
                        />
                        <Text style={s.consent}>{t("cConsent")}</Text>
                      </Pressable>
                      <AIReviewConsent
                        language={language}
                        checked={aiModerationConsent}
                        onToggle={() => void toggleAIReview("share")}
                        hasAudio={!!audio}
                      />
                      <Button
                        title={
                          protestant
                            ? t("previewBurden")
                            : tr("Preview confession")
                        }
                        disabled={busy || recording}
                        onPress={() => {
                          if (!theme) {
                            setThemeOpen(true);
                            setError(
                              communityCopy(language, "needConfessionTheme"),
                            );
                            return;
                          }
                          if ((!body.trim() && !audio) || !consent) {
                            setError(t("cNeed"));
                            return;
                          }
                          setError("");
                          setPreview(fingerprint);
                        }}
                      />
                    </View>
                  </>
                )}
                <PreviewDialog
                  visible={preview === fingerprint}
                  busy={busy}
                  onClose={() => setPreview("")}
                  closeLabel={tr("Close preview")}
                >
                  <Text accessibilityRole="header" style={s.title}>
                    {protestant ? t("previewBurden") : tr("Preview confession")}
                  </Text>
                  <Notice text={error} />
                  <Body small>{d("audienceSummary")}</Body>
                  <Body small>
                    {communityCopy(language, "responseNotGuaranteed")}
                  </Body>
                  {!!body.trim() && <Body>{body.trim()}</Body>}
                  {!!audio && (
                    <View
                      style={{ flexShrink: 0, gap: 12, paddingVertical: 4 }}
                    >
                      <AudioPlayback id={audio} language={language} />
                    </View>
                  )}
                  <Body small>
                    {t("c_" + theme)} · {t("c_" + responseType)}
                  </Body>
                  <Button
                    title={busy ? tr("Sending…") : t("cSubmit")}
                    disabled={busy}
                    loading={busy}
                    onPress={() => void run(share)}
                  />
                  <TextAction
                    title={protestant ? t("editBurden") : tr("Edit confession")}
                    icon="create-outline"
                    disabled={busy}
                    onPress={() => setPreview("")}
                  />
                </PreviewDialog>
              </>
            )}
            {page === "success" && (
              <>
                <Text style={s.title}>
                  {t(success === "reply" ? "cReplySent" : "cSuccess")}
                </Text>
                {success !== "reply" && (
                  <Text style={s.intro}>{t("cAfter")}</Text>
                )}
                <Text style={s.note}>
                  {successItem && successItem.status !== "pending"
                    ? t(
                        successItem.status === "approved"
                          ? "cApproved"
                          : successItem.status === "reported"
                            ? "cReported"
                            : "cRejected",
                      )
                    : confessionAICopy[language].pending}
                </Text>
                {support && <Text style={s.note}>{t("cSupport")}</Text>}
                {btn("cMine", () => void run(() => load("mine")))}
              </>
            )}
            {page === "list" && (
              <>
                <Text style={s.title}>{t("cChoose")}</Text>
                <Text style={s.intro}>{t("cChooseSub")}</Text>
                {(reserved.length > 0 || items.length > 0) ? (
                  <View style={s.activityList}>
                    {reserved.map((x) => (
                      <ActivityRow key={x.id} icon={x.hasAudio ? "mic-outline" : "document-text-outline"}
                        eyebrow={t("cResume")}
                        title={t("c_" + x.theme)}
                        detail={[t("c_" + x.responseType), `${t("cReserved")} ${new Date(x.reservedUntil!).toLocaleString(language)}`].join(" · ")}
                        disabled={busy} onPress={() => void run(() => open(x.id))} />
                    ))}
                    {items.map((x) => (
                      <ActivityRow key={x.id} icon={x.hasAudio ? "mic-outline" : "document-text-outline"}
                        title={t("c_" + x.theme)}
                        detail={[t("c_" + x.responseType), t(x.hasAudio ? "cAudio" : "cBody")].join(" · ")}
                        disabled={busy} onPress={() => void run(() => open(x.id, true))} />
                    ))}
                  </View>
                ) : !busy && <Text style={s.note}>{t("cEmpty")}</Text>}
                <TextAction title={t("cRefresh")} icon="refresh-outline" disabled={busy} onPress={() => void run(() => load("list"))} />
              </>
            )}
            {page === "mine" && (
              <>
                <Text accessibilityRole="header" style={s.title}>{t("cMine")}</Text>
                {mineRows.length ? (
                  [
                    { kind: "confession", title: whatIShared, pagination: sharedPagination },
                    { kind: "reply", title: comfortIOffered, pagination: offeredPagination },
                  ].map(({ kind, title, pagination }) => {
                    if (!pagination.items.length) return null;
                    return (
                      <View key={kind} style={s.activityList}>
                        <Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>
                        <Pagination {...pagination} />
                        {pagination.items.map((x) => (
                          <ActivityRow
                            key={x.id}
                            icon={x.hasAudio ? "mic-outline" : x.kind === "reply" ? "heart-outline" : "document-text-outline"}
                            title={t("c_" + x.theme)}
                            eyebrow={x.status === "pending" ? t("cInReview") : statusLabel(x)}
                            detail={[
                              t("c_" + x.responseType),
                              x.hasApprovedComfort ? comfortReceived : "",
                              new Date(x.created).toLocaleDateString(language, { month: "short", day: "numeric", year: "numeric" }),
                              x.thanked ? t("cReceivedThanks") : "",
                            ].filter(Boolean).join(" · ")}
                            disabled={busy}
                            onPress={() => void run(() => open(x.id))}
                          />
                        ))}
                      </View>
                    );
                  })
                ) : (
                  <Text style={s.note}>{t("cNoMine")}</Text>
                )}
                <TextAction title={t("cRefresh")} icon="refresh-outline" disabled={busy} onPress={() => void run(() => load("mine"))} />
              </>
            )}
            {page === "detail" && detail && (
              <>
                {ownBurden && (
                  <>
                    <View style={s.detailHeader}>
                      <Text accessibilityRole="header" style={[s.sectionTitle, s.detailHeading]}>
                        {whatIShared}
                      </Text>
                      <ActionOptions
                        label={communityCopy(language, "moreActions")}
                        actions={burdenActions}
                        disabled={actionsDisabled}
                      />
                    </View>
                    {blockPrompt}
                    {reportPrompt}
                  </>
                )}
                {detail.mine && detail.kind === "reply" && (
                  <>
                    {original && (
                      <>
                        <Text accessibilityRole="header" style={s.sectionTitle}>{whatTheyShared}</Text>
                        {detailCard(original)}
                      </>
                    )}
                    <Text accessibilityRole="header" style={s.sectionTitle}>{comfortIOffered}</Text>
                  </>
                )}
                {detailCard(detail)}
                {detail.mine && detail.kind === "reply" && detail.thanked && (
                  detail.thankNote ? (
                    <View style={s.detailCard}>
                      <ActivityRow icon="heart-outline" title={t("cReceivedThanks")} />
                      <View style={s.detailBody}>
                        <Text selectable style={s.detailText}>{detail.thankNote}</Text>
                      </View>
                    </View>
                  ) : <Body>{tr("Someone sent you a private thank-you for the comfort you offered.")}</Body>
                )}
                {detail.mine && detail.kind === "confession" ? (
                  <>
                    {reply && (
                      <>
                        <Text accessibilityRole="header" style={s.sectionTitle}>
                          {comfortReceived}
                        </Text>
                        {detailCard(reply)}
                        {reply.status === "approved" && (
                          <>
                            <ComfortFriendRequest key={reply.id} replyId={reply.id} language={language} />
                            {reply.thanked ? (
                              <Text style={s.note}>{t("cThanked")}</Text>
                            ) : reply.thankNoteStatus === "pending" ? (
                              <Text style={s.note}>{communityCopy(language, "thankNotePending")}</Text>
                            ) : !reply.supportsThankNote ? (
                              btn("cThank", () => void run(async () => {
                                await confessionAPI("thank", { id: reply.id });
                                await open(detail.id);
                              }))
                            ) : (
                              <>
                                {reply.thankNoteStatus === "rejected" && (
                                  <Body small>{communityCopy(language, "thankNoteRejected")}</Body>
                                )}
                                {btn("cThank", () => {
                                  setError("");
                                  setThanksOpen(true);
                                })}
                                <PreviewDialog
                                  visible={thanksOpen}
                                  busy={busy}
                                  onClose={() => setThanksOpen(false)}
                                  closeLabel={tr("Close")}
                                >
                                  <Text accessibilityRole="header" style={s.subheading}>{t("cThank")}</Text>
                                  <Notice text={error} />
                                  <Body small>{communityCopy(language, "thankNoteReview")}</Body>
                                  <Field
                                    label={communityCopy(language, "thankNote")}
                                    value={thanksDraft}
                                    onChangeText={setThanksDraft}
                                    maxLength={THANK_NOTE_LIMIT}
                                    multiline
                                  />
                                  <Button
                                    title={t("cThank")}
                                    icon="heart-outline"
                                    loading={busy}
                                    disabled={busy}
                                    onPress={() => void run(async () => {
                                      await confessionAPI("thank", { id: reply.id, note: thanksDraft.trim() });
                                      setThanksDraft("");
                                      setThanksOpen(false);
                                      await open(detail.id);
                                    })}
                                  />
                                  <TextAction
                                    title={tr("Cancel")}
                                    disabled={busy}
                                    onPress={() => setThanksOpen(false)}
                                  />
                                </PreviewDialog>
                              </>
                            )}
                          </>
                        )}
                      </>
                    )}
                  </>
                ) : !detail.mine && detail.kind === "confession" ? (
                  <>
                    <Text style={s.note}>
                      {t("cReserved")}{" "}
                      {new Date(detail.reservedUntil!).toLocaleString(language)}
                      {"\n"}
                      {t("cReservedNote")}
                    </Text>
                    <Card>
                      <Text style={s.subheading}>{t("cListen")}</Text>
                      <Body>{t("cListenSub")}</Body>
                      {Platform.OS !== "web" && !replyAudio && !recording && (
                        <Row>
                          <Chip
                            compact
                            title={tr("Put it into words")}
                            selected={!replyAudioOpen}
                            onPress={() => setReplyAudioOpen(false)}
                          />
                          <Chip
                            compact
                            title={tr("Record instead")}
                            selected={replyAudioOpen}
                            onPress={() => setReplyAudioOpen(true)}
                          />
                        </Row>
                      )}
                      {!replyAudioOpen && (
                        <Field
                          label={t("cReplyLabel")}
                          value={draft}
                          onChangeText={setDraft}
                          multiline
                          maxLength={3000}
                        />
                      )}
                      {replyAudioOpen && Platform.OS !== "web" && (
                        <View style={{ gap: 14 }}>
                          <Body small>{t("cAudioNotice")}</Body>
                          <Recorder
                            language={language}
                            value={replyAudio}
                            onChange={(value) => {
                              setReplyAudio(value);
                              setReplyAIConsent(false);
                              setReplyPreview("");
                            }}
                            onBusyChange={setRecording}
                          />
                          {replyAudio && (
                            <AudioPlayback
                              id={replyAudio}
                              language={language}
                            />
                          )}
                        </View>
                      )}
                      <AIReviewConsent
                        language={language}
                        hasAudio={!!replyAudio}
                        checked={replyAIConsent}
                        onToggle={() => void toggleAIReview("reply")}
                      />
                      <Button
                        title={t("previewBurden")}
                        disabled={
                          busy ||
                          recording ||
                          (!replyAudio && draft.trim().length < 3)
                        }
                        onPress={() => {
                          setError("");
                          setReplyPreview(replyFingerprint);
                        }}
                      />
                      <PreviewDialog
                        visible={replyPreview === replyFingerprint}
                        busy={busy}
                        onClose={() => setReplyPreview("")}
                        closeLabel={tr("Close preview")}
                      >
                        <Text accessibilityRole="header" style={s.title}>
                          {comfortPreviewTitle}
                        </Text>
                        <Notice text={error} />
                        <Body small>{comfortAudience}</Body>
                        {!!draft.trim() && <Body>{draft.trim()}</Body>}
                        {replyAudio && (
                          <View
                            style={{
                              flexShrink: 0,
                              gap: 12,
                              paddingVertical: 4,
                            }}
                          >
                            <AudioPlayback
                              id={replyAudio}
                              language={language}
                            />
                          </View>
                        )}
                        <Button
                          title={busy ? tr("Sending…") : t("cOffer")}
                          disabled={busy}
                          loading={busy}
                          onPress={() => void run(sendComfort)}
                        />
                        <TextAction
                          title={tr("Back")}
                          icon="create-outline"
                          disabled={busy}
                          onPress={() => setReplyPreview("")}
                        />
                      </PreviewDialog>
                    </Card>
                    {btn("cReport", () => setReport(detail.id), true)}
                    {btn("cBlock", () => setBlockTarget(detail.id), true)}
                  </>
                ) : null}
              </>
            )}
            {!ownBurden && blockPrompt}
            {!ownBurden && reportPrompt}
            {page === "review" && (
              <>
                <Text style={s.title}>{t("cReview")}</Text>
                <Text style={s.intro}>{t("cReviewIntro")}</Text>
                <Text style={s.note}>{t("cSupport")}</Text>
                {priorityFailed && <SafetyReviewUnavailable />}
                <Disclosure title={safetyReviewCopy[language].guide}>
                  <Body small>{safetyReviewCopy[language].steps}</Body>
                  <Body small>{safetyReviewCopy[language].limits}</Body>
                  <TextAction
                    title={safetyCopy(language).link}
                    icon="arrow-forward"
                    onPress={() => router.push("/help")}
                  />
                </Disclosure>
                {thanksNotes.length > 0 && (
                  <View style={s.activityList}>
                    <Text accessibilityRole="header" style={s.sectionTitle}>{communityCopy(language, "thankNoteModeration")}</Text>
                    {thanksNotes.map((note) => (
                      <Card key={note.revision}>
                        <Body>{note.body}</Body>
                        <Row>
                          {(["approved", "rejected"] as const).map((decision) => (
                            <Button
                              key={decision}
                              title={t(decision === "approved" ? "cApprove" : "cReject")}
                              secondary
                              disabled={busy}
                              onPress={() => void run(async () => {
                                await confessionAPI("moderate_thanks", {
                                  id: note.id,
                                  revision: note.revision,
                                  decision,
                                });
                                await load("review");
                              })}
                            />
                          ))}
                        </Row>
                      </Card>
                    ))}
                  </View>
                )}
                {[...items]
                  .sort(
                    (a, b) =>
                      Number(
                        priorityIds.includes(b.id) ||
                          needsPriorityReview(b, reviewReports),
                      ) -
                      Number(
                        priorityIds.includes(a.id) ||
                          needsPriorityReview(a, reviewReports),
                      ),
                  )
                  .map((x) => (
                    <View key={x.id}>
                      {card(x)}
                      <Card>
                        <Field
                          label={reviewMessages[language].noteLabel}
                          value={notes[x.id] || ""}
                          onChangeText={(value) => {
                            setNotes((n) => ({ ...n, [x.id]: value }));
                            if (reviewHint.id === x.id)
                              setReviewHint({ id: "", text: "" });
                          }}
                        />
                        {reviewHint.id === x.id && (
                          <Notice text={reviewHint.text} />
                        )}
                        {["approved", "rejected"].map((decision) => (
                          <Button
                            key={decision}
                            secondary
                            title={t(
                              decision === "approved" ? "cApprove" : "cReject",
                            )}
                            onPress={() =>
                              void run(async () => {
                                const note = confessionReviewNote(
                                  decision,
                                  notes[x.id] || "",
                                );
                                if (!note) {
                                  // Shown beside this card, where the tap was.
                                  setReviewHint({
                                    id: x.id,
                                    text: reviewMessages[language].note,
                                  });
                                  return;
                                }
                                await confessionAPI("moderate", {
                                  id: x.id,
                                  decision,
                                  note,
                                });
                                setReviewHint({
                                  id: "",
                                  text: reviewMessages[language][
                                    decision === "approved"
                                      ? "approved"
                                      : "rejected"
                                  ],
                                });
                                await load("review");
                                refreshPrayerBadges();
                              })
                            }
                          />
                        ))}
                      </Card>
                    </View>
                  ))}
                {!reviewHint.id && !!reviewHint.text && (
                  <Notice text={reviewHint.text} />
                )}
                {btn("cRefresh", () => void run(() => load("review")), true)}
              </>
            )}
            {page === "room" && <SafetyFooter />}
          </Screen>
        </SurfaceTheme>
        {page === "detail" && thankYouHeart && (
          <PrivateThankYouHeart key={thankYouHeart} reducedMotion={reducedMotion} onDone={dismissThankYouHeart} />
        )}
      </View>
      <PreviewDialog
        visible={communityPrompt !== null}
        onClose={() => setCommunityPrompt(null)}
        closeLabel={t("cancel")}
      >
        <Text style={s.subheading}>
          {confessionAICopy[language].permissionPrompt}
        </Text>
        <CommunityAIPermission
          language={language}
          onEnabled={() => {
            if (communityPrompt === "share") setAIModerationConsent(true);
            if (communityPrompt === "reply") setReplyAIConsent(true);
            setCommunityPrompt(null);
          }}
        />
        <Button
          secondary
          title={t("cancel")}
          onPress={() => setCommunityPrompt(null)}
        />
      </PreviewDialog>
    </>
  );
}
const s = StyleSheet.create({
  title: { ...sharedStyles.heading },
  sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: "600" },
  activityList: { gap: 8 },
  intro: { ...sharedStyles.body },
  subheading: { ...sharedStyles.subheading, color: colors.cardInk },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailHeading: { flex: 1 },
  detailCard: { backgroundColor: colors.white, borderRadius: 20, overflow: "hidden" },
  detailBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  detailText: { color: colors.cardInk, fontSize: 16, lineHeight: 25 },
  tags: { flexDirection: "row", alignItems: "flex-start", flexWrap: "wrap", gap: 7 },
  status: { color: colors.cardMuted, fontSize: 13, lineHeight: 20 },
  confession: {
    fontFamily: Platform.OS === "android" ? "serif" : "Georgia",
    color: colors.cardInk,
    fontSize: 22,
    lineHeight: 36,
  },
  note: { color: colors.muted, fontSize: 13, lineHeight: 22 },
  check: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    paddingVertical: 12,
    minHeight: 49,
  },
  consent: { flex: 1, fontSize: 13, lineHeight: 22, color: room.ink },
  aiDetailsButton: {
    alignSelf: "flex-start",
    paddingLeft: 35,
    paddingVertical: 6,
    minHeight: 36,
    justifyContent: "center",
  },
  aiDetailsLink: {
    color: room.muted,
    fontSize: 12,
    textDecorationLine: "underline",
  },
  aiDetails: {
    color: room.muted,
    fontSize: 12,
    lineHeight: 20,
    paddingLeft: 35,
    paddingBottom: 10,
  },
});
