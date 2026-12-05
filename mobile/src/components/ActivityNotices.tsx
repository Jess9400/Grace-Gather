import { notificationTime } from "../lib/notification-time";
import studyCopy from "../lib/pro-study-preview.json";
import { ActivityRow } from "./ActivityRow";
import { collaborationCopy } from "../lib/study-collaboration-copy";
import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { backend } from "../lib/backend";
import { useApp } from "../lib/state";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { refreshPrayerBadges } from "../lib/prayers";
import { Body, Notice } from "./quiet-ui";
import { isProtestant } from "../lib/church-calendar";
import { AppState } from "react-native";
import { onNotificationRefresh, useUnreadCounts } from "../lib/notification-counts";
import {
  activityDestination,
  activitySnapshot,
  friendNoticeLabel,
  friendNoticeText,
  studyNoticeText,
  groupUnreadActivity,
  isFriendNotice,
  showsInNotifications,
  type ActivityItem,
} from "../lib/activity-notices";

const words = {
  en: {
    burdenLabel: "Unburden",
    discussionLabel: "Discussion",
    confession: "Someone responded to your confession",
    discussion: "A discussion you joined has a new reply",
    moderation: "Items need moderation",
    admin: "Open moderation",
    unread: "Unread",
    error: "Some notifications could not load. Please try again later.",
  },
  pt: {
    burdenLabel: "Desabafos",
    discussionLabel: "Discussão",
    confession: "Alguém respondeu à sua confissão",
    discussion: "Uma conversa da qual você participa tem uma nova resposta",
    moderation: "Itens precisam de moderação",
    admin: "Abrir moderação",
    unread: "Não lida",
    error:
      "Não foi possível carregar algumas notificações. Tente novamente mais tarde.",
  },
  es: {
    burdenLabel: "Desahogos",
    discussionLabel: "Debate",
    confession: "Alguien respondió a tu confesión",
    discussion:
      "Hay una nueva respuesta en una conversación en la que participas",
    moderation: "Hay elementos pendientes de moderación",
    admin: "Abrir moderación",
    unread: "Sin leer",
    error: "No se pudieron cargar algunas notificaciones. Inténtalo más tarde.",
  },
  ru: {
    burdenLabel: "Поддержка",
    discussionLabel: "Обсуждение",
    confession: "Кто-то ответил на вашу исповедь",
    discussion: "Новый ответ в обсуждении, в котором вы участвуете",
    moderation: "Материалы ожидают проверки",
    admin: "Открыть модерацию",
    unread: "Не прочитано",
    error: "Не удалось загрузить некоторые уведомления. Попробуйте позже.",
  },
};
export default function ActivityNotices({
  onLoadError,
  retry = 0,
  filter = "all",
}: {
  onLoadError?: (failed: boolean) => void;
  retry?: number;
  filter?: "all" | "friends" | "activity";
}) {
  const { profile } = useApp();
  const tr = useInterfaceCopy();
  const t = words[profile.language];
  const groupReview = useUnreadCounts()?.people.groupReview ?? 0;
  const burdenReply = {
    en: "Someone responded to your burden",
    pt: "Alguém respondeu ao seu desabafo",
    es: "Alguien respondió a tu desahogo",
    ru: "Кто-то ответил на ваше сообщение",
  }[profile.language];
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [opening, setOpening] = useState(false);
  const loadVersion = useRef(0);
  const [pending, setPending] = useState(0);
  const [staff, setStaff] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    onLoadError?.(error);
  }, [error, onLoadError]);
  useFocusEffect(
    useCallback(() => {
      void retry; // A retry remounts this focus subscription and fetches again.
      let active = true;
      const load = () => {
        if (!backend || AppState.currentState !== "active") return;
        const version = ++loadVersion.current;
        void activitySnapshot(backend)
          .then(({ data, error }) => {
            if (!active || version !== loadVersion.current) return;
            setError(!!error);
            if (!error) {
              setItems(data?.items ?? []);
              setPending(Number(data?.pendingModeration) || 0);
            }
          })
          .catch(() => {
            if (active && version === loadVersion.current) setError(true);
          });
      };
      if (backend)
        void Promise.resolve(backend.rpc("staff_role"))
          .then(({ data, error }) => {
            if (active)
              setStaff(!error && (data === "admin" || data === "moderator"));
          })
          .catch(() => {
            if (active) setStaff(false);
          });
      load();
      const timer = setInterval(load, staff ? 10000 : 30000);
      const unsubscribe = onNotificationRefresh(load);
      const foreground = AppState.addEventListener("change", (state) => {
        if (state === "active") load();
      });
      return () => {
        active = false;
        clearInterval(timer);
        unsubscribe();
        foreground.remove();
      };
    }, [retry, staff]),
  );
  const groups = groupUnreadActivity(items).filter(
    ({ item }) =>
      showsInNotifications(item.kind) && (filter === "all" ||
      (filter === "friends"
        ? isFriendNotice(item.kind)
        : !isFriendNotice(item.kind))),
  );
  async function openActivity(item: ActivityItem, ids: string[]) {
    if (!backend || opening) return;
    setOpening(true);
    loadVersion.current++;
    try {
      const results = await Promise.all(
        ids.map((id) => backend!.rpc("activity_mark_read", { p_id: id })),
      );
      if (results.some((result) => result.error))
        throw Error("mark_read_failed");
      loadVersion.current++;
      setItems((old) => old.filter((value) => !ids.includes(value.id)));
      setError(false);
      refreshPrayerBadges();
      router.push(activityDestination(item));
    } catch {
      setError(true);
    } finally {
      setOpening(false);
    }
  }
  return (
    <>
      {!onLoadError && <Notice text={error ? t.error : ""} />}
      {filter !== "friends" && (staff || pending + groupReview > 0) && (
        <ActivityRow
          icon="shield-checkmark-outline"
          title={t.admin}
          detail={pending + groupReview > 0 ? `${t.moderation} · ${pending + groupReview}` : undefined}
          onPress={() => router.push("/admin")}
        />
      )}
      {filter === "friends" && !groups.length && (
        <Body small>
          {{
            en: "No new friend acceptances.",
            pt: "Nenhum pedido de amizade foi aceito recentemente.",
            es: "No se han aceptado solicitudes de amistad recientemente.",
            ru: "Пока никто не принял ваш запрос в друзья.",
          }[profile.language]}
        </Body>
      )}
      {groups.map(({ item, ids }) => {
        const friend = isFriendNotice(item.kind);
        const study = item.kind === "study_invitation" || item.kind === "study_comment";
        const discussion = item.kind === "discussion_reply";
        const unburden = isProtestant(profile);
        const eyebrow = friend
          ? friendNoticeLabel(profile.language)
          : study
            ? collaborationCopy(profile.language).invitation
            : discussion ? t.discussionLabel : unburden ? t.burdenLabel : tr("Confession");
        const title = friend
          ? friendNoticeText(profile.language, item)
          : study
            ? studyNoticeText(
                profile.language,
                item,
                item.plan !== undefined ? studyCopy[profile.language].planTitles[item.plan] : undefined,
              )
            : item.kind === "confession_thanks"
              ? tr("Someone sent you a private thank-you for the comfort you offered.")
              : discussion ? t.discussion : unburden ? burdenReply : t.confession;
        const updates = {
          en: `${ids.length} new updates`,
          pt: `${ids.length} novas atualizações`,
          es: `${ids.length} novedades`,
          ru: `Новых уведомлений: ${ids.length}`,
        }[profile.language];
        return (
          <ActivityRow
            key={item.id}
            icon={friend ? "people-outline" : study ? "book-outline" : discussion ? "chatbubbles-outline" : "heart-outline"}
            eyebrow={eyebrow}
            title={title}
            detail={[ids.length > 1 ? updates : t.unread, notificationTime(item.created_at, profile.language)].filter(Boolean).join(" · ")}
            disabled={opening}
            onPress={() => void openActivity(item, ids)}
          />
        );
      })}
    </>
  );
}
