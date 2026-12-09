import { markGroupMessagesRead } from "../lib/people-activity";
import { communityCopy } from "../lib/community-copy";
import { friendCopy } from "../lib/friends-copy";
import { interfaceCopy } from "../lib/interface-copy";
import { useCallback, useRef, useState } from "react";
import { Platform, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Body, Busy, Button, Notice, Screen, colors, serif } from "../components/quiet-ui";
import { CelestialAvatar } from "../components/MemberAvatar";
import ActionOptions from "../components/ActionOptions";
import HelpLine from "../components/HelpLine";
import WeekCandles from "../components/WeekCandles";
import WeekArt, { weekArtView } from "../components/WeekArt";
import { useApp } from "../lib/state";
import { avatarVariant } from "../lib/avatar";
import { needsSupport } from "../lib/safety";
import { track } from "../lib/analytics";
import { proBillingUIEnabled, showUpgrade } from "../lib/membership";
import {
  disableWeekMornings,
  enableWeekMornings,
  memberPushEnabled,
  registerMemberPush,
  refreshWeekMornings,
  weekMorningsOn,
} from "../lib/notifications";
import { weekMorningsFor } from "../lib/week-reminder";
import {
  WEEK_MINIMUM,
  setWeekName,
  forgetWeekState,
  markWeekSeen,
  selectWeekGroup,
  sendWeekMessage,
  weekAnsweredOn,
  weekCommand,
  weekDayNumber,
  weekError,
  weekGroups,
  weekLanguage,
  weekRoomParams,
  weekSafety,
  weekTopic,
  weekTopicIds,
  type WeekMessage,
  type WeekGroupStage,
  type WeekState,
} from "../lib/week-together";
import { weekCopy, weekFormingLine } from "../lib/week-copy";
import { WRITE_WORDS, mayWrite } from "../lib/community-write";
import { useWeekLive } from "../lib/week-live";
import { usableName } from "../lib/profile-name";
import { recall, remember } from "../lib/remember";

type Room = { state: WeekState; messages: WeekMessage[] };

// "A week together": one screen that is the invitation, the waiting room and
// the group itself, depending on where the person is.
// A message the person has just sent, shown until the server has it.
let sentCount = 0;
function outgoing(body: string): WeekMessage {
  sentCount += 1;
  return {
    id: `local-${sentCount}`, body, name: "", mine: true,
    // No "waiting" label while it is being saved: it shows for the group at
    // once. If the server holds it, the next refresh says so.
    created_at: new Date().toISOString(), pending: false, key: "me",
  };
}

export default function Week() {
  const { groupId, topic, stage: stageParam } = useLocalSearchParams<{
    groupId?: string; topic?: string; stage?: string;
  }>();
  const stage = stageParam === "upcoming" || stageParam === "live" ? stageParam : undefined;
  return <WeekRoom key={JSON.stringify([groupId, topic, stage])} groupId={groupId} topicParam={topic} stage={stage} />;
}

function WeekRoom({ groupId, topicParam, stage }: { groupId?: string; topicParam?: string; stage?: WeekGroupStage }) {
  const { profile } = useApp();
  const preferredLanguage = weekLanguage(profile.language);
  // The room opens with what it showed last time, then refreshes.
  const roomKey = `room:${groupId ?? ""}:${topicParam ?? ""}:${stage ?? ""}`;
  const [state, setState] = useState<WeekState | null>(() => recall<Room>(roomKey)?.state ?? null);
  const [messages, setMessages] = useState<WeekMessage[]>(() => recall<Room>(roomKey)?.messages ?? []);
  // Messages just sent, shown until the server has them.
  const [outbox, setOutbox] = useState<WeekMessage[]>([]);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [draft, setDraft] = useState("");
  const [adult, setAdult] = useState(false);
  const [support, setSupport] = useState(false);
  // After a finished week, "See the next group" shows the invitation again.
  const [again, setAgain] = useState(false);
  const alive = useRef(true);
  // Morning notifications: null until we know, and never offered on the web.
  const [mornings, setMornings] = useState<boolean | null>(null);
  // Phone alerts, which carry "Your group has opened": null until we know.
  const [alerts, setAlerts] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await weekCommand<WeekState>("state", { language: preferredLanguage ?? "en" });
      if (!alive.current) return;
      const selected = selectWeekGroup(next, groupId, topicParam, stage, preferredLanguage);
      if (selected?.id && !groupId) {
        router.setParams({ groupId: selected.id, topic: undefined, stage: undefined });
        return;
      }
      const list = selected?.status === "open"
        ? await weekCommand<WeekMessage[]>("messages", weekRoomParams(selected.id))
        : [];
      if (!alive.current) return;
      remember<Room>(roomKey, { state: next, messages: list });
      setState(next);
      setMessages(list);
      setFailed(false);
      void refreshWeekMornings(weekMorningsFor(next, profile.language)).catch(() => {});
      void weekMorningsOn().then((on) => alive.current && setMornings(on)).catch(() => {});
      if (selected?.status === "forming")
        void memberPushEnabled().then((on) => alive.current && setAlerts(on)).catch(() => {});
    } catch {
      if (alive.current) setFailed(true);
    }
  }, [groupId, topicParam, stage, preferredLanguage, profile.language, roomKey]);

  useFocusEffect(
    useCallback(() => {
      alive.current = true;
      void load();
      // New answers appear while the group is on screen, and only then.
      const timer = setInterval(() => void load(), 20000);
      return () => {
        alive.current = false;
        clearInterval(timer);
      };
    }, [load]),
  );
  const mine = state ? selectWeekGroup(state, groupId, topicParam, stage, preferredLanguage) : undefined;
  const room = weekRoomParams(mine?.id);
  const lookingAtGroup = !!mine && mine.status === "open" && !again;
  // Others' approved messages arrive within a second instead of at the next
  // 20-second refresh, which stays as the fallback.
  const announce = useWeekLive(lookingAtGroup ? mine.id : undefined, load);
  const readIds = lookingAtGroup ? messages.filter((message) => !message.mine).map((message) => message.id).join(",") : "";
  const latestAt = lookingAtGroup && readIds ? String(mine.latestAt ?? "") : "";
  useFocusEffect(useCallback(() => {
    if (readIds) void markGroupMessagesRead(readIds.split(",")).catch(() => {});
    if (latestAt) void markWeekSeen(latestAt).catch(() => {});
  }, [readIds, latestAt]));
  const lang = (mine && !again ? weekLanguage(mine.language) : preferredLanguage) ?? preferredLanguage;
  if (!lang) return (
    <Screen back>
      {!state && !failed ? <Busy /> : <Body>{communityCopy(profile.language, "noChatGroups")}</Body>}
    </Screen>
  );
  const say = (key: Parameters<typeof weekCopy>[1], values?: Record<string, number | string>) =>
    weekCopy(lang, key, values);
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      await work();
      forgetWeekState();
      await load();
    } catch (error) {
      const code = weekError(error);
      if (code === "week_group_limit") {
        setNotice(communityCopy(profile.language, "freeGroupUsed"));
        if (proBillingUIEnabled()) showUpgrade("week_group_limit");
      } else if (code.includes("group_closed")) {
        setNotice(say("groupClosed"));
        forgetWeekState();
        await load();
      } else {
        setNotice(say(code.includes("no_links") ? "noLinks" : code.includes("rate_limited") ? "slow" : "failed"));
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  };

  if (!state)
    return (
      <Screen back>
        {failed ? <Notice text={say("failed")} /> : <Busy />}
      </Screen>
    );
  if (groupId && !mine) return (
    <Screen back>
      <Notice text={say("groupUnavailable")} />
      <Button title={say("exploreGroups")} onPress={() => router.replace("/groups")} />
    </Screen>
  );

  const requestedTopic = topicParam ? weekTopic(topicParam, lang) : null;
  const activeGroup = weekGroups(state).find((group) => !group.ended);
  const viewingAnother = !mine && !!activeGroup && !state.multipleGroups;
  // Where the app can sell Pro, a second group leads to the offer.
  const offerPro = proBillingUIEnabled();
  const showingInvitation = !mine || (mine.ended && again);
  const topic = !mine || showingInvitation
    ? requestedTopic ?? weekTopic(weekTopicIds[0], lang)
    : weekTopic(mine.topic, lang);
  if (!topic) return null;
  // "Tell me each morning": asked for once, and easy to turn off again.
  const morningControl =
    Platform.OS === "web" || mornings === null || !mine || mine.ended ? null : mornings ? (
      <View style={s.morning}>
        <Text style={s.muted}>{say("morningOn")}</Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => void disableWeekMornings().then(() => setMornings(false))}
        >
          <Text style={s.morningOff}>{say("morningOff")}</Text>
        </Pressable>
      </View>
    ) : (
      <Button
        secondary
        title={say("morning")}
        onPress={() =>
          void enableWeekMornings(weekMorningsFor(state, profile.language))
            .then((on) => {
              setMornings(on);
              if (!on) setNotice(say("morningDenied"));
            })
            .catch(() => setNotice(say("failed")))
        }
      />
    );

  // 1. The invitation for the selected topic.
  if (!mine || showingInvitation) {
    const count = state.forming[topic.id]?.count ?? 0;
    const displayName = usableName(profile.name, 60) || state.name;
    const liveClosed = stage === "live" && !state.live?.[topic.id]?.joinable;
    // Someone who confirmed their age before does not need to again.
    const isAdult = adult || state.adult;
    const ready = isAdult && !!displayName && !liveClosed;
    return (
      <Screen back keyboard>
        <WeekArt tradition={profile.tradition} view={weekArtView(topic.id)} crossAt={125} style={s.art} />
        <Text style={s.eyebrow}>
          {`${say("chatGroup")}${stage === "live" ? "" : ` · ${say("opensAtFour")}`}`.toUpperCase()}
        </Text>
        <Text style={s.big}>{topic.title}</Text>
        <Text style={s.lead}>{topic.lead}</Text>
        <Text style={s.muted}>{say("groupsIntro")}</Text>
        {!viewingAnother && state.freeGroupAvailable === true && (
          <Text style={s.muted}>{communityCopy(profile.language, "oneFreeGroup")}</Text>
        )}
        <Text style={s.muted}>
          {viewingAnother && !offerPro
            ? say("alreadyInGroup")
            : stage === "live"
              ? say(liveClosed ? "groupClosed" : "groupJoinable")
              : requestedTopic && !stage
                ? say("joinAvailability")
                : weekFormingLine(lang, count)}
        </Text>
        {viewingAnother && offerPro && !liveClosed ? (
          // Already in a group on Free: Join is offered like anywhere else,
          // and tapping it opens the Pro offer, which is what a second group needs.
          <>
            <Button
              title={say(stage === "live" ? "joinLiveGroup" : count > 0 ? "join" : "joinFirst")}
              onPress={() => showUpgrade("week_group_limit")}
            />
            <Button secondary title={say("openYourGroup")}
              onPress={() => router.replace({ pathname: "/week", params: weekRoomParams(activeGroup?.id) })} />
          </>
        ) : viewingAnother ? (
          <Button title={say("openYourGroup")}
            onPress={() => router.replace({ pathname: "/week", params: weekRoomParams(activeGroup?.id) })} />
        ) : liveClosed ? (
          <Button
            title={say("joinNextGroup")}
            onPress={() => {
              setNotice("");
              router.setParams({ stage: "upcoming" });
            }}
          />
        ) : (
          <>
            <View style={s.rule} />
            <Text style={s.eyebrow}>{say("beforeTitle").toUpperCase()}</Text>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isAdult }}
              onPress={() => setAdult(!isAdult)}
              style={s.check}
            >
              <View style={[s.box, isAdult && s.boxOn]}>
                {isAdult && <Ionicons name="checkmark" size={16} color={colors.paper} />}
              </View>
              <Text style={s.lead}>{say("adult")}</Text>
            </Pressable>
            <Text style={s.muted}>{say("rules")}</Text>
            {displayName ? (
              <Text style={s.muted}>{say("appearAs", { name: displayName })}</Text>
            ) : (
              <>
                <Text style={s.muted}>{say("addProfileName")}</Text>
                <Button secondary title={say("editProfile")} onPress={() => router.push("/preferences")} />
              </>
            )}
            {!!notice && <Notice text={notice} />}
            <Button
              title={say(stage === "live" ? "joinLiveGroup" : count > 0 ? "join" : "joinFirst")}
              disabled={!ready}
              loading={busy}
              onPress={() =>
                void run(async () => {
                  if (!state.adult) await weekCommand("adult");
                  if (!state.name && displayName) await setWeekName(displayName);
                  const joined = await weekCommand<{ groupId?: string }>("join", {
                    topic: topic.id, language: lang, stage, multipleGroups: true,
                  });
                  if (joined.groupId || requestedTopic)
                    router.setParams({ groupId: joined.groupId, topic: undefined, stage: undefined });
                  track("week_joined", { topic: topic.id });
                  setAgain(false);
                })
              }
            />
          </>
        )}
      </Screen>
    );
  }

  // 2. Waiting for enough people to open the room.
  if (mine.status === "forming") {
    return (
      <Screen back centered>
        <View style={s.center}>
          <WeekCandles lit={0} />
        </View>
        <Text style={[s.eyebrow, s.centerText]}>
          {`${topic.title} · ${say("opensAtFour")}`.toUpperCase()}
        </Text>
        <Text style={[s.question, s.centerText]}>{say("youreIn")}</Text>
        <View style={[s.rule, s.centerRule]} />
        <Text style={[s.lead, s.centerText]}>
          {say(mine.count >= WEEK_MINIMUM ? "inEnough" : "inWaiting", { n: mine.count })}
        </Text>
        {!!notice && <Notice text={notice} />}
        <Button title={say("invite")} onPress={() => void Share.share({ message: say("inviteText") }).catch(() => {})} />
        {/* While waiting there is no morning to plan: offer the alert that
            says the group has opened. It also turns the mornings on. */}
        {Platform.OS === "web" || alerts === null ? null : alerts ? (
          <Text style={[s.muted, s.centerText]}>{say("tellMeOpenOn")}</Text>
        ) : (
          <Button
            secondary
            title={say("tellMeOpen")}
            onPress={() =>
              void registerMemberPush(profile.language)
                .then(async () => {
                  setAlerts(true);
                  setMornings(await enableWeekMornings(weekMorningsFor(state, profile.language)));
                })
                .catch(() => setNotice(say("morningDenied")))
            }
          />
        )}
        <Button
          secondary
          title={say("changeMind")}
          loading={busy}
          onPress={() => void run(async () => {
            await weekCommand("leave", room);
            router.dismissTo({ pathname: "/friends", params: { view: "groups" } });
          })}
        />
      </Screen>
    );
  }

  // 3. The group itself.
  const day = weekDayNumber(mine.startsOn);
  // Suggested groups have no daily questions; they talk about their topic.
  const today = mine.week === 1 ? topic.days[day - 1] ?? null : null;
  // What was just sent shows at once, before the server answers.
  const shown = [...messages, ...outbox];
  const last = shown.at(-1)?.id;
  // In the first week each day has its own question, so the conversation is
  // marked where a new day begins and answers stay with their question.
  const daily = mine.week === 1 && topic.days.length > 0;
  const dayOf = (m: WeekMessage) => (daily ? weekDayNumber(mine.startsOn, new Date(m.created_at)) : 0);
  const answered = daily && !mine.ended ? weekAnsweredOn(messages, mine.startsOn, day) : 0;
  const dayMark = (n: number) => {
    const info = topic.days[n - 1];
    const isToday = n === day && !mine.ended;
    return (
      <View key={`day-${n}`} style={s.dayMark} accessibilityRole="header">
        <Text style={s.dayMarkTitle}>
          {`${isToday ? say("today") : say("dayShort", { n })} · ${info.name}`.toUpperCase()}
        </Text>
        <Text style={s.dayMarkNote}>
          {!isToday ? info.question : answered ? say("answered", { n: answered, m: Math.max(mine.count, answered) }) : say("empty")}
        </Text>
      </View>
    );
  };
  const people = (key: "keepInTouch" | "keepInTouchEnded") => (
    <>
      <Text style={[s.muted, s.centerText]}>{say(key)}</Text>
      <Button secondary title={say("seePeople")}
        onPress={() => router.push({ pathname: "/week-people", params: room })} />
    </>
  );
  // Sending never waits for the safety check: the message shows for the
  // group at once and is checked right after. One the check does not pass
  // is taken back out and waits for a moderator.
  const send = async () => {
    const text = draft.trim();
    if (!text) return;
    // Group messages are checked by AI; the person agrees to that first.
    // "Not now" leaves what they wrote in the box.
    if (!(await mayWrite(profile.language))) {
      // Never silent: say why nothing was sent and how to send it.
      if (alive.current) setNotice(WRITE_WORDS[profile.language].declined);
      return;
    }
    if (!alive.current) return;
    setDraft("");
    setNotice("");
    const local = outgoing(text);
    setOutbox((list) => [...list, local]);
    // Someone who writes something worrying sees where help is, privately.
    if (needsSupport(text)) setSupport(true);
    const groupId = mine.id;
    void sendWeekMessage(text, groupId, () => { announce(); if (alive.current) void load(); })
      // The message shows for the others as soon as it is saved, so they are
      // told now, and again after the check in case it was taken back out.
      .then(() => { announce(); forgetWeekState(); return load(); })
      .catch((error) => {
        if (!alive.current) return;
        setDraft((current) => current || text);
        const code = weekError(error);
        setNotice(say(code.includes("no_links") ? "noLinks" : code.includes("rate_limited") ? "slow" : "failed"));
      })
      .finally(() => {
        if (alive.current) setOutbox((list) => list.filter((m) => m.id !== local.id));
      });
  };
  return (
    <Screen
      back
      scrollToEndKey={last}
      footer={
        mine.ended ? undefined : (
          <View style={s.composer}>
            <TextInput
              accessibilityLabel={say("write")}
              placeholder={say("write")}
              placeholderTextColor={colors.muted}
              value={draft}
              onChangeText={setDraft}
              maxLength={1000}
              multiline
              editable={!busy}
              style={s.input}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={say("send")}
              accessibilityState={{ disabled: busy || !draft.trim() }}
              disabled={busy || !draft.trim()}
              onPress={() => void send()}
              style={[s.send, (busy || !draft.trim()) && { opacity: 0.4 }]}
            >
              <Ionicons name="arrow-forward" size={20} color={colors.paper} />
            </Pressable>
          </View>
        )
      }
    >
      <View style={s.center}>
        <WeekCandles lit={mine.ended ? 7 : day} />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={say("people")}
        onPress={() => router.push("/week-people")}
        style={s.center}
      >
        <Text style={[s.eyebrow, s.centerText]}>
          {`${mine.week > 1 ? say("week", { n: mine.week }) + " · " : ""}${say("day", { n: day })} · ${topic.title}`.toUpperCase()}
          {"  ›"}
        </Text>
      </Pressable>
      {today ? (
        <>
          <Text style={[s.question, s.centerText]}>{today.question}</Text>
          <Text style={[s.then, s.centerText]}>{today.then}</Text>
          <View style={[s.rule, s.centerRule]} />
          <Text style={[s.verse, s.centerText]}>
            {`“${today.verse.text}” ${today.verse.ref}`}
          </Text>
        </>
      ) : (
        <Text style={[s.question, s.centerText]}>{topic.suggested && topic.lead ? topic.lead : say("openWeek")}</Text>
      )}
      {mine.ended && (
        <>
          <Notice text={say("ended")} />
          {people("keepInTouchEnded")}
          <Button title={say("next")} onPress={() => setAgain(true)} />
        </>
      )}
      {shown.length === 0 && !mine.ended && <Text style={[s.muted, s.centerText]}>{say("empty")}</Text>}
      {shown.flatMap((m, i) => [
        dayOf(m) > 0 && (i === 0 || dayOf(shown[i - 1]) !== dayOf(m)) ? dayMark(dayOf(m)) : null,
        m.mine ? (
          <View key={m.id} style={s.mine}>
            <Text style={s.mineText}>{m.body}</Text>
            {m.pending && <Text style={s.muted}>{say("pendingReview")}</Text>}
          </View>
        ) : (
          <View key={m.id} style={s.message}>
            <CelestialAvatar variant={avatarVariant(m.key)} size={38} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={s.nameRow}>
                <Text style={s.name}>{m.name}</Text>
                <ActionOptions
                  label={communityCopy(profile.language, "moreActions")}
                  disabled={busy}
                  actions={[
                    {
                      title: say("report"),
                      icon: "flag-outline",
                      onPress: () => void run(async () => {
                        await weekSafety("report", m.id);
                        setNotice(say("reported"));
                      }),
                    },
                    {
                      title: say("block"),
                      icon: "ban-outline",
                      destructive: true,
                      confirmation: {
                        message: friendCopy(profile.language, "Block this person?"),
                        cancelLabel: interfaceCopy(profile.language, "Cancel"),
                      },
                      onPress: () => void run(() => weekSafety("block", m.id)),
                    },
                  ]}
                />
              </View>
              <Text style={s.said}>{m.body}</Text>
            </View>
          </View>
        ),
      ])}
      {/* A new day nobody has answered yet still gets its mark under older answers. */}
      {daily && !mine.ended && shown.length > 0 && answered === 0 && dayMark(day)}
      {morningControl}
      {support && <HelpLine gentle />}
      {!!notice && <Notice text={notice} />}
      {/* The last evening: the group decides together whether to carry on. */}
      {day === 7 && !mine.ended && (
        <View style={s.keep}>
          <Text style={s.keepTitle}>{say("keepTitle")}</Text>
          <Body small>{say("keepBody", { n: mine.staying, m: mine.count })}</Body>
          <View style={s.keepRow}>
            <View style={{ flex: 1 }}>
              <Button
                title={say("keepYes")}
                secondary={mine.stay !== true}
                onPress={() => void run(() => weekCommand("stay", { stay: true, ...room }))}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                title={say("keepNo")}
                secondary={mine.stay !== false}
                onPress={() => void run(() => weekCommand("stay", { stay: false, ...room }))}
              />
            </View>
          </View>
        </View>
      )}
      {day === 7 && !mine.ended && people("keepInTouch")}
    </Screen>
  );
}
const s = StyleSheet.create({
  eyebrow: { color: colors.goldInk, fontSize: 11.5, letterSpacing: 2, fontWeight: "600" },
  art: { height: 250, borderRadius: 26 },
  big: { color: "#FFF8E9", fontFamily: serif, fontSize: 40, lineHeight: 46 },
  lead: { color: colors.ink, fontSize: 17, lineHeight: 26 },
  muted: { color: colors.muted, fontSize: 14.5, lineHeight: 21 },
  rule: { width: 34, height: 2, backgroundColor: colors.gold, marginVertical: 6 },
  centerRule: { alignSelf: "center" },
  center: { alignItems: "center" },
  centerText: { textAlign: "center" },
  check: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 },
  box: {
    width: 26,
    height: 26,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
  question: { color: "#FFF8E9", fontFamily: serif, fontSize: 28, lineHeight: 37 },
  then: { color: colors.goldInk, fontSize: 15, lineHeight: 22 },
  verse: { color: colors.muted, fontSize: 14.5, lineHeight: 22, fontStyle: "italic" },
  message: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  name: { color: colors.muted, fontSize: 13 },
  said: { color: colors.ink, fontSize: 17, lineHeight: 25 },
  mine: {
    alignSelf: "flex-end",
    maxWidth: "82%",
    backgroundColor: colors.green,
    borderRadius: 22,
    borderBottomRightRadius: 6,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  mineText: { color: colors.paper, fontSize: 17, lineHeight: 24 },
  dayMark: { alignItems: "center", gap: 3, paddingTop: 10, borderTopWidth: 1, borderColor: colors.line },
  dayMarkTitle: { color: colors.goldInk, fontSize: 11.5, letterSpacing: 1.6, fontWeight: "600", textAlign: "center" },
  dayMarkNote: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: "center" },
  keep: {
    borderWidth: 1,
    borderColor: "#C9A45C66",
    backgroundColor: "#C9A45C1A",
    borderRadius: 22,
    padding: 16,
    gap: 10,
  },
  keepTitle: { color: "#FFF8E9", fontFamily: serif, fontSize: 21, lineHeight: 27 },
  keepRow: { flexDirection: "row", gap: 10 },
  morning: { flexDirection: "row", alignItems: "center", gap: 12, justifyContent: "center" },
  morningOff: { color: colors.goldInk, fontSize: 14.5, fontWeight: "600" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 10 },
  input: {
    flex: 1,
    minHeight: 48,
    maxHeight: 130,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#C9A45C44",
    backgroundColor: colors.white,
    color: colors.ink,
    fontSize: 16,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.green,
    alignItems: "center",
    justifyContent: "center",
  },
});
