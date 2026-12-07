import { notificationTime } from "../lib/notification-time";
import JournalCleanupNotice from "./JournalCleanupNotice";
import SafetyFooter from "./SafetyFooter";
import SafetyReviewBadge, {
  SafetyReviewUnavailable,
  useSafetyReviewIds,
} from "./SafetyReviewBadge";
import GatheringReminders from "../components/GatheringReminders";
import ActivityNotices from "./ActivityNotices";
import MemberPhoneAlerts from "./MemberPhoneAlerts";
import PrayerSchedule from "../components/PrayerSchedule";
import PreviewDialog from "./PreviewDialog";
import HelpLine from "./HelpLine";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, View } from "react-native";
import { useCommunity } from "../lib/discussion-state";
import { useCallback, useEffect, useRef, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Card,
  Button,
  Field,
  Notice,
  colors,
} from "../components/quiet-ui";
import { FilterStrip } from "../components/CommunityControls";
import { ActivityRow } from "./ActivityRow";
import ActionOptions, { type ActionOption } from "./ActionOptions";
import { communityCopy } from "../lib/community-copy";
import { Pagination, usePagination } from "./Pagination";
import { usePrayers, type Prayer, type PrayerNotice } from "../lib/prayers";
import { prayerTime } from "../lib/prayer-time";
import { useApp } from "../lib/state";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { track } from "../lib/analytics";
import { mayWrite } from "../lib/community-write";
export default function PrayerPage({
  mode = "requests",
}: {
  mode?: "requests" | "notifications" | "review";
}) {
  const { userId } = useCommunity();
  const { settings } = useLocalSearchParams<{ settings?: string }>();
  return <PrayerRoom key={`${userId ?? "guest"}:${mode}:${settings ?? ""}`} mode={mode} />;
}
function PrayerRoom({
  mode,
}: {
  mode: "requests" | "notifications" | "review";
}) {
  const { data, error, busy, userId, load, act } = usePrayers();
  // Praying answers the invitation: its notifications need no "Mark read".
  const answered = (id: string) =>
    (data?.notices ?? []).filter(
      (n) => !n.is_read && n.kind !== "prayed" && n.request?.id === id,
    );
  async function pray(id: string) {
    if (!(await act("pray", id))) return;
    track("prayed_for_someone");
    for (const n of answered(id)) await act("read", n.id);
  }
  // Invitations already answered (prayed for earlier, or elsewhere) clear themselves.
  const cleared = useRef(new Set<string>());
  useEffect(() => {
    const stale = (data?.notices ?? []).filter(
      (n) => !n.is_read && n.kind !== "prayed" && n.request?.prayed && !cleared.current.has(n.id),
    );
    if (!stale.length || busy) return;
    stale.forEach((n) => cleared.current.add(n.id));
    void (async () => {
      for (const n of stale) await act("read", n.id);
    })();
  }, [data, busy, act]);
  const { ids: priorityIds, failed: priorityFailed } = useSafetyReviewIds(
    "prayers",
    mode === "review",
  );
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);
  const { profile } = useApp(),
    tr = useInterfaceCopy();
  const notificationLabels = {
    en: [
      "All",
      "Activity",
      "Friend requests",
      "Prayers",
      "Gatherings",
      "Settings",
    ],
    pt: [
      "Todas",
      "Atividade",
      "Pedidos de amizade",
      "Orações",
      "Encontros",
      "Configurações",
    ],
    es: [
      "Todas",
      "Actividad",
      "Solicitudes de amistad",
      "Oraciones",
      "Encuentros",
      "Ajustes",
    ],
    ru: [
      "Все",
      "Активность",
      "Запросы в друзья",
      "Молитвы",
      "Встречи",
      "Настройки",
    ],
  }[profile.language];
  const { compose, tab: initial, settings } = useLocalSearchParams<{ compose?: string; tab?: string; settings?: string }>();
  const [noticeFilter, setNoticeFilter] = useState("all");
  const [settingsOpen, setSettingsOpen] = useState(settings === "1");
  const [retry, setRetry] = useState(0);
  const [notificationErrors, setNotificationErrors] = useState({
    activity: false,
    gatherings: false,
  });
  const activityError = useCallback(
    (failed: boolean) =>
      setNotificationErrors((old) =>
        old.activity === failed ? old : { ...old, activity: failed },
      ),
    [],
  );
  const gatheringsError = useCallback(
    (failed: boolean) =>
      setNotificationErrors((old) =>
        old.gatherings === failed ? old : { ...old, gatherings: failed },
      ),
    [],
  );
  const noticesFailed =
    ((noticeFilter === "all" || noticeFilter === "prayers" || settingsOpen) &&
      !!error) ||
    ((noticeFilter === "all" ||
      noticeFilter === "activity" ||
      noticeFilter === "friends") &&
      notificationErrors.activity) ||
    ((noticeFilter === "all" || noticeFilter === "gatherings") &&
      notificationErrors.gatherings);
  const notificationsError = {
    en: "Some notifications could not load. Please try again.",
    pt: "Não foi possível carregar algumas notificações. Tente novamente.",
    es: "No se pudieron cargar algunas notificaciones. Inténtalo de nuevo.",
    ru: "Не удалось загрузить некоторые уведомления. Попробуйте ещё раз.",
  }[profile.language];
  const [tab, setTab] = useState(
      mode === "requests" ? (initial === "mine" ? "mine" : "requests") : mode,
    ),
    [writing, setWriting] = useState(mode === "requests" && compose === "1");
  const pageTitle =
    mode === "notifications"
      ? "Notifications"
      : mode === "review"
        ? "Moderation"
        : "Prayer requests";
  const [theme, setTheme] = useState(""),
    [reason, setReason] = useState(""),
    [anonymous, setAnonymous] = useState(true),
    [scheduled, setScheduled] = useState(false),
    [date, setDate] = useState(""),
    [time, setTime] = useState("");
  const [scheduleError, setScheduleError] = useState("");
  const [preview, setPreview] = useState(""),
    [when, setWhen] = useState<string | null>(null),
    [notice, setNotice] = useState("");
  const [report, setReport] = useState<string | null>(null),
    [reportText, setReportText] = useState(""),
    [decision, setDecision] = useState("");
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [selectedNoticeId, setSelectedNoticeId] = useState<string | null>(null);
  const selectedNotice = data?.notices.find((item) => item.id === selectedNoticeId);
  const prayerNoticeTitle = (item: PrayerNotice) => tr(
    item.kind === "time"
      ? "It is time to pray together"
      : item.kind === "prayed"
        ? "Someone prayed for you"
        : "A prayer invitation",
  );
  function closePrayerNotice() {
    setSelectedNoticeId(null);
    setReport(null);
    setReportText("");
  }
  const requestRows = (tab === "mine" ? data?.mine : data?.requests.filter((p) => !p.own)) ?? [];
  const requestPagination = usePagination(mode === "requests" ? requestRows : [], 6);
  const selectedRequest = requestRows.find((row) => row.id === selectedRequestId);
  function closeRequestDetail() {
    setSelectedRequestId(null);
    setReport(null);
    setReportText("");
  }
  const fingerprint = JSON.stringify([
    theme,
    reason,
    anonymous,
    scheduled,
    date,
    time,
    profile.name,
  ]);
  const format = (at: string) =>
    new Date(at).toLocaleString(profile.language, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  function checkPreview() {
    try {
      setWhen(scheduled ? prayerTime(date, time) : null);
      setScheduleError("");
      setPreview(fingerprint);
      setNotice("");
    } catch (e) {
      setPreview("");
      setScheduleError(e instanceof Error ? e.message : "Please try again.");
    }
  }
  async function publish() {
    if (preview !== fingerprint) return;
    try {
      if (scheduled) prayerTime(date, time);
    } catch (e) {
      setPreview("");
      setScheduleError(e instanceof Error ? e.message : "Please try again.");
      return;
    }
    // A prayer request is checked by AI; the person agrees to that first.
    if (!(await mayWrite(profile.language))) return;
    if (
      await act("create", null, {
        theme,
        reason,
        alias: anonymous ? "" : profile.name,
        starts_at: when,
      })
    ) {
      track("prayer_request_created", { scheduled: !!when, anonymous });
      setWriting(false);
      setTheme("");
      setReason("");
      setPreview("");
      requestPagination.onPageChange(0);
      setTab("mine");
      setNotice("Your prayer request is saved. You’ll find it in My requests.");
    }
  }
  function card(p: Prayer, review = false) {
    const actions: ActionOption[] = [];
    if (p.own && !["closed", "rejected"].includes(p.status)) {
      actions.push({
        title: tr("Close request"),
        icon: "lock-closed-outline",
        destructive: true,
        confirmation: {
          message: communityCopy(profile.language, "closePrayerConfirmation"),
          cancelLabel: tr("Cancel"),
        },
        onPress: () => void act("close", p.id),
      });
    }
    if (!p.own && p.status === "approved" && !review) {
      actions.push({
        title: tr("Report"),
        icon: "flag-outline",
        onPress: () => {
          setReport(p.id);
          setReportText("");
        },
      });
    }
    return (
      <Card key={p.id}>
        {review && priorityIds.includes(p.id) && <SafetyReviewBadge />}
        <Body small>{p.alias || tr("Anonymous member")}</Body>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Heading>{p.theme}</Heading>
          </View>
          <ActionOptions
            label={communityCopy(profile.language, "moreActions")}
            actions={actions}
            disabled={busy}
          />
        </View>
        <Body>{p.reason}</Body>
        <Body small>
          {p.scheduled ? format(p.starts_at) : tr("Pray whenever you can")}
        </Body>
        {/* Never "0 people prayed": a quiet line until the first prayer. */}
        {(!p.own || p.status === "approved") && (
          <Body>
            {p.own
              ? p.count === 0
                ? tr("Shared with the community. We'll let you know when someone prays for you.")
                : p.count === 1
                  ? tr("1 person prayed for you")
                  : tr("{count} people prayed for you").replace(
                      "{count}",
                      String(p.count),
                    )
              : p.count === 0
                ? tr("Be the first to pray for this.")
                : p.count === 1
                  ? tr("1 person has prayed")
                  : tr("{count} people have prayed").replace(
                      "{count}",
                      String(p.count),
                    )}
          </Body>
        )}
        {p.own && (
          <>
            <Body small>{tr(p.status)}</Body>
            {!!p.review_reason && <Body>{p.review_reason}</Body>}
          </>
        )}
        {!p.own && p.status === "approved" && !review && (
          <Button
            title={tr(
              p.prayed
                ? "You prayed for this person"
                : new Date(p.starts_at).getTime() > now
                  ? "Prayer time has not arrived"
                  : "I prayed for you",
            )}
              disabled={
                busy || p.prayed || new Date(p.starts_at).getTime() > now
              }
              onPress={() => void pray(p.id)}
            />
        )}
        {report === p.id && (
          <>
            <Field
              label={tr("Reason for reporting")}
              value={reportText}
              onChangeText={setReportText}
              maxLength={500}
              multiline
            />
            <Button
              title={tr("Send report")}
              disabled={busy || !reportText.trim()}
              onPress={() =>
                void act("report", p.id, { reason: reportText }).then((ok) => {
                  if (ok) setReport(null);
                })
              }
            />
            <Button
              secondary
              title={tr("Cancel")}
              onPress={() => setReport(null)}
            />
          </>
        )}
        {review && (
          <>
            {p.reports?.map((r, i) => (
              <Body key={i}>{r}</Body>
            ))}
            <Field
              label={tr("Private review explanation")}
              value={decision}
              onChangeText={setDecision}
              maxLength={500}
            />
            {p.status === "pending" && (
              <Button
                title={tr("Approve request")}
                disabled={busy}
                onPress={() => void act("review", p.id, { status: "approved" })}
              />
            )}
            <Button
              secondary
              title={tr("Reject request")}
              disabled={busy || !decision.trim()}
              onPress={() =>
                void act("review", p.id, {
                  status: "rejected",
                  reason: decision,
                })
              }
            />
          </>
        )}
      </Card>
    );
  }
  if (!userId)
    return (
      <Screen back home place={mode === "requests" ? "altar" : undefined}>
        <Heading>{tr(pageTitle)}</Heading>
        {mode === "notifications" && <JournalCleanupNotice />}
        <Body>
          {tr(
            mode === "requests"
              ? "Sign in to request a prayer or pray for someone."
              : "Account and sign in",
          )}
        </Body>
        <Button title={tr("Sign in")} onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  if (mode === "review" && !data?.moderator)
    return (
      <Screen back home>
        <Heading>{tr("Moderation")}</Heading>
        <Notice
          text={
            error
              ? tr(error)
              : data
                ? tr("A moderator account is required.")
                : tr("Loading…")
          }
        />
      </Screen>
    );
  if (mode === "notifications" && selectedNotice)
    return (
      <Screen back home onBack={closePrayerNotice}>
        <Heading>{prayerNoticeTitle(selectedNotice)}</Heading>
        <Body small>{notificationTime(selectedNotice.created_at, profile.language)}</Body>
        <Notice text={tr(error)} />
        {card(selectedNotice.request)}
        {!selectedNotice.is_read && (
          <Button
            secondary
            title={tr("Mark read")}
            disabled={busy}
            onPress={() => void act("read", selectedNotice.id).then((ok) => {
              if (ok) closePrayerNotice();
            })}
          />
        )}
      </Screen>
    );
  if (mode === "requests" && selectedRequestId)
    return (
      <Screen back home place="altar" onBack={closeRequestDetail}>
        <Notice text={tr(error)} />
        {selectedRequest ? card(selectedRequest) : <Body>{tr("No prayer requests here yet.")}</Body>}
        <SafetyFooter />
      </Screen>
    );
  return (
    <Screen back home place={mode === "requests" ? "altar" : undefined}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Heading>{tr(pageTitle)}</Heading>
        </View>
        {mode === "notifications" && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={notificationLabels[5]}
            onPress={() => setSettingsOpen(true)}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="settings-outline" size={23} color={colors.ink} />
          </Pressable>
        )}
      </View>
      <PreviewDialog
        visible={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        closeLabel={tr("Close")}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Heading>{notificationLabels[5]}</Heading>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("Close")}
            onPress={() => setSettingsOpen(false)}
            style={{
              width: 44,
              height: 44,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="close" size={23} color={colors.ink} />
          </Pressable>
        </View>
        <MemberPhoneAlerts />
        <Notice text={tr(error)} />
        <Check
          label={tr("Receive prayer notifications in the app")}
          value={data?.enabled ?? false}
          onChange={(value) => {
            if (!busy) void act("preferences", null, { enabled: value });
          }}
        />
      </PreviewDialog>
      {mode === "notifications" && <JournalCleanupNotice />}
      {mode !== "notifications" && <Notice text={tr(error || notice)} />}
      {!writing && (
        <>
          {mode === "requests" && (
            <Button
              compact
              icon="create-outline"
              title={tr("Request a prayer")}
              onPress={() => {
                setWriting(true);
                setPreview("");
                setNotice("");
              }}
            />
          )}
          {mode === "notifications" && (
            <FilterStrip
              compact
              value={noticeFilter}
              onChange={setNoticeFilter}
              options={[
                "all",
                "activity",
                "friends",
                "prayers",
                "gatherings",
              ].map((value, index) => ({
                value,
                label: notificationLabels[index],
              }))}
            />
          )}
          {mode === "notifications" && noticesFailed && (
            <>
              <Notice text={notificationsError} />
              <Button
                secondary
                title={tr("Try again")}
                onPress={() => {
                  void load();
                  setRetry((value) => value + 1);
                }}
              />
            </>
          )}
          {mode === "requests" && (
            <FilterStrip
              compact
              value={tab}
              onChange={(value) => {
                requestPagination.onPageChange(0);
                setTab(value);
              }}
              options={[
                { value: "requests", label: tr("Pray for others") },
                { value: "mine", label: tr("My requests") },
              ]}
            />
          )}
          {tab === "notifications" && (
            <>
              {(noticeFilter === "all" || noticeFilter === "activity" || noticeFilter === "friends") && (
                <ActivityNotices filter={noticeFilter === "friends" ? "friends" : noticeFilter === "activity" ? "activity" : "all"}
                  onLoadError={activityError} retry={retry} />
              )}
              {(noticeFilter === "all" || noticeFilter === "gatherings") && (
                <GatheringReminders
                  compact
                  onLoadError={gatheringsError}
                  retry={retry}
                />
              )}
              {(noticeFilter === "all" || noticeFilter === "prayers") && (
                <>
                  {!!data?.notices.some((n) => !n.is_read) && (
                    <Button
                      secondary
                      title={tr("Mark prayer notifications read")}
                      onPress={() => void act("read")}
                    />
                  )}
                  {data?.notices
                    .filter((n) => !n.is_read)
                    .map((n) => (
                      <ActivityRow
                        key={n.id}
                        icon="heart-outline"
                        eyebrow={notificationLabels[3]}
                        title={prayerNoticeTitle(n)}
                        detail={[n.request.theme, notificationTime(n.created_at, profile.language)].filter(Boolean).join(" · ")}
                        disabled={busy}
                        onPress={() => setSelectedNoticeId(n.id)}
                        accessory={
                          <ActionOptions
                            label={`${communityCopy(profile.language, "moreActions")} · ${prayerNoticeTitle(n)}`}
                            disabled={busy}
                            actions={[{ icon: "checkmark-outline", title: tr("Mark read"), onPress: () => void act("read", n.id) }]}
                          />
                        }
                      />
                    ))}
                  {noticeFilter === "prayers" &&
                    data &&
                    !error &&
                    !data.notices.some((n) => !n.is_read) && (
                      <Body>{tr("No prayer notifications yet.")}</Body>
                    )}
                </>
              )}
            </>
          )}
          {tab === "review" && priorityFailed && <SafetyReviewUnavailable />}
          {mode === "requests" && (
            <>
              <Pagination {...requestPagination} />
              {requestPagination.items.map((p) => (
                <ActivityRow
                  key={p.id}
                  icon="heart-outline"
                  title={p.theme}
                  eyebrow={p.own ? tr(p.status) : p.alias || tr("Anonymous member")}
                  detail={[
                    p.scheduled ? format(p.starts_at) : tr("Pray whenever you can"),
                    p.own && p.count > 0
                      ? p.count === 1
                        ? tr("1 person prayed for you")
                        : tr("{count} people prayed for you").replace("{count}", String(p.count))
                      : "",
                  ].filter(Boolean).join(" · ")}
                  onPress={() => setSelectedRequestId(p.id)}
                />
              ))}
              {data && !requestRows.length && <Body>{tr("No prayer requests here yet.")}</Body>}
            </>
          )}
          {tab === "review" && (
            <>
              {data?.review.slice()
                .sort((a, b) => Number(priorityIds.includes(b.id)) - Number(priorityIds.includes(a.id)))
                .map((p) => card(p, true))}
              {data && !data.review.length && <Body>{tr("No prayer requests here yet.")}</Body>}
            </>
          )}
        </>
      )}
      {writing && (
        <>
          <Field
            label={tr("Prayer theme")}
            value={theme}
            onChangeText={setTheme}
            maxLength={80}
          />
          <Field
            label={tr("What would you like prayer for?")}
            value={reason}
            onChangeText={setReason}
            maxLength={1200}
            multiline
          />
          <Check
            label={tr("Share anonymously")}
            value={anonymous}
            onChange={setAnonymous}
          />
          {anonymous && (
            <Body small>
              {tr(
                "Anonymous to other members; linked to your account for moderation.",
              )}
            </Body>
          )}
          <Check
            label={tr("Choose a shared prayer time")}
            value={scheduled}
            onChange={(value) => {
              setScheduled(value);
              setScheduleError("");
            }}
          />
          {scheduled && (
            <>
              <Body small>
                {tr("Your local time zone")}:{" "}
                {Intl.DateTimeFormat().resolvedOptions().timeZone}
              </Body>
              <PrayerSchedule
                date={date}
                time={time}
                onDateChange={(value) => {
                  setDate(value);
                  setScheduleError("");
                }}
                onTimeChange={(value) => {
                  setTime(value);
                  setScheduleError("");
                }}
              />
              <Body small>
                {tr("Between 5 minutes and 30 days from now.")}
              </Body>
              {!!scheduleError && <Notice text={tr(scheduleError)} />}
            </>
          )}
          <HelpLine />
          <Body small>
            {tr(
              "Prayer requests are reviewed before sharing. Please respect others’ privacy.",
            )}
          </Body>
          <Button
            secondary
            title={tr("Preview request")}
            disabled={
              !theme.trim() ||
              !reason.trim() ||
              (!anonymous && !profile.name.trim())
            }
            onPress={checkPreview}
          />
          {!anonymous && !profile.name.trim() && (
            <Button
              secondary
              title={tr("Edit profile")}
              onPress={() => router.push("/profile")}
            />
          )}
          <PreviewDialog visible={preview === fingerprint} busy={busy} onClose={() => setPreview("")} closeLabel={tr("Close preview")}>
              <Heading>{tr("Preview request")}</Heading>
              <Notice text={tr(error || scheduleError)} />
              <Body small>
                {anonymous ? tr("Anonymous member") : profile.name}
              </Body>
              <Heading>{theme.trim()}</Heading>
              <Body>{reason.trim()}</Body>
              <Body>{when ? format(when) : tr("Pray whenever you can")}</Body>
              <Button
                title={tr(busy ? "Sharing…" : "Share my prayer request")}
                disabled={busy}
                loading={busy}
                onPress={() => void publish()}
              />
              <Button secondary title={tr("Edit")} disabled={busy} onPress={() => setPreview("")} />
          </PreviewDialog>
          <Button
            secondary
            title={tr("Cancel")}
            onPress={() => setWriting(false)}
          />
        </>
      )}
      {mode === "requests" && !writing && <SafetyFooter />}
    </Screen>
  );
}

function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onChange(!value)}
      style={{ minHeight: 48, justifyContent: "center" }}
    >
      <Body>
        {value ? "☑" : "☐"} {label}
      </Body>
    </Pressable>
  );
}
