import { notificationTime } from "../lib/notification-time";
import studyCopy from "../lib/pro-study-preview.json";
import { TextAction } from "./CommunityControls";
import { collaborationCopy } from "../lib/study-collaboration-copy";
import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { backend } from "../lib/backend";
import { useApp } from "../lib/state";
import { refreshPrayerBadges } from "../lib/prayers";
import { Body, Card, Notice } from "./quiet-ui";
import { isProtestant } from "../lib/church-calendar";
import { Ionicons } from "@expo/vector-icons";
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
  type ActivityItem,
} from "../lib/activity-notices";

const words = {
  en: {
    confession: "Someone responded to your confession",
    discussion: "A discussion you joined has a new reply",
    moderation: "Items need moderation",
    open: "Open",
    admin: "Open moderation",
    unread: "Unread",
    error: "Some notifications could not load. Please try again later.",
  },
  pt: {
    confession: "Alguém respondeu à sua confissão",
    discussion: "Uma conversa da qual você participa tem uma nova resposta",
    moderation: "Itens precisam de moderação",
    open: "Abrir",
    admin: "Abrir moderação",
    unread: "Não lida",
    error:
      "Não foi possível carregar algumas notificações. Tente novamente mais tarde.",
  },
  es: {
    confession: "Alguien respondió a tu confesión",
    discussion:
      "Hay una nueva respuesta en una conversación en la que participas",
    moderation: "Hay elementos pendientes de moderación",
    open: "Abrir",
    admin: "Abrir moderación",
    unread: "Sin leer",
    error: "No se pudieron cargar algunas notificaciones. Inténtalo más tarde.",
  },
  ru: {
    confession: "Кто-то ответил на вашу исповедь",
    discussion: "Новый ответ в обсуждении, в котором вы участвуете",
    moderation: "Материалы ожидают проверки",
    open: "Открыть",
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
  const t = words[profile.language];
  const groupReview = useUnreadCounts()?.people.groupReview ?? 0;
  const burdenReply = {
    en: "Someone responded to your burden",
    pt: "Alguém respondeu ao seu desabafo",
    es: "Alguien respondió a tu desahogo",
    ru: "Кто-то ответил на ваше сообщение",
  }[profile.language];
  const thanks = {
    en: "Someone thanked you for offering comfort",
    pt: "Alguém agradeceu pelo conforto que você ofereceu",
    es: "Alguien te agradeció el consuelo que ofreciste",
    ru: "Вас поблагодарили за поддержку",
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
      item.kind !== "discussion_reply" && (filter === "all" ||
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
        <Card>
          <Body small>
            <Ionicons
              name="shield-checkmark-outline"
              size={15}
              accessible={false}
            />
            {"  "}
            {
              {
                en: "Moderation",
                pt: "Moderação",
                es: "Moderación",
                ru: "Модерация",
              }[profile.language]
            }
          </Body>
          {pending + groupReview > 0 && (
            <Body>
              {t.moderation} · {pending + groupReview}
            </Body>
          )}
          <TextAction title={t.admin} onPress={() => router.push("/admin")} />
        </Card>
      )}
      {filter === "friends" && (
        <>
          {!groups.length && (
            <Body small>
              {
                {
                  en: "No new friend requests.",
                  pt: "Nenhum novo pedido de amizade.",
                  es: "No hay nuevas solicitudes de amistad.",
                  ru: "Новых запросов в друзья нет.",
                }[profile.language]
              }
            </Body>
          )}
          <TextAction
            title={
              {
                en: "Manage friend requests",
                pt: "Ver pedidos de amizade",
                es: "Ver solicitudes de amistad",
                ru: "Запросы в друзья",
              }[profile.language]
            }
            onPress={() =>
              router.push({
                pathname: "/friends",
                params: { view: "friends", requests: "1" },
              })
            }
          />
        </>
      )}
      {groups.map(({ item, ids }) => (
        <Card key={item.id}>
          <Body small>
            <Ionicons
              name={
                isFriendNotice(item.kind)
                  ? "people-outline"
                  : item.kind.startsWith("study_")
                    ? "book-outline"
                    : item.kind !== "discussion_reply"
                      ? "heart-outline"
                      : "chatbubbles-outline"
              }
              size={15}
              accessible={false}
            />
            {"  "}
            {isFriendNotice(item.kind)
              ? friendNoticeLabel(profile.language)
              : item.kind.startsWith("study_")
                ? collaborationCopy(profile.language).invitation
                : item.kind !== "discussion_reply"
                  ? isProtestant(profile)
                    ? {
                        en: "Unburden",
                        pt: "Desabafos",
                        es: "Desahogos",
                        ru: "Поддержка",
                      }[profile.language]
                    : {
                        en: "Confession",
                        pt: "Confissão",
                        es: "Confesión",
                        ru: "Исповедь",
                      }[profile.language]
                  : {
                      en: "Discussion",
                      pt: "Discussão",
                      es: "Debate",
                      ru: "Обсуждение",
                    }[profile.language]}
          </Body>
          <Body>
            {isFriendNotice(item.kind)
              ? friendNoticeText(profile.language, item)
              : item.kind === "study_invitation" ||
                  item.kind === "study_comment"
                ? studyNoticeText(
                    profile.language,
                    item,
                    item.plan !== undefined
                      ? studyCopy[profile.language].planTitles[item.plan]
                      : undefined,
                  )
                : item.kind === "confession_thanks"
                  ? thanks
                  : item.kind === "confession_reply"
                    ? isProtestant(profile)
                      ? burdenReply
                      : t.confession
                    : t.discussion}
          </Body>
          {ids.length > 1 && (
            <Body small>
              {
                {
                  en: `${ids.length} new updates`,
                  pt: `${ids.length} novas atualizações`,
                  es: `${ids.length} novedades`,
                  ru: `Новых уведомлений: ${ids.length}`,
                }[profile.language]
              }
            </Body>
          )}
          <Body small>
            {[t.unread, notificationTime(item.created_at, profile.language)]
              .filter(Boolean)
              .join(" · ")}
          </Body>
          <TextAction
            icon="arrow-forward"
            title={t.open}
            disabled={opening}
            onPress={() => void openActivity(item, ids)}
          />
        </Card>
      ))}
    </>
  );
}
