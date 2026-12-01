import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  View,
  Pressable,
  Text,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { randomUUID } from "expo-crypto";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { StudyAction as Button, StudyHeader } from "./StudyControls";
import { Body, colors } from "./quiet-ui";
import type { Language } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import { friends, type Friend } from "../lib/friends";
import {
  readingConnections,
  readingPlanGroups,
  ownedReadingGroup,
} from "../lib/reading-connections";
import { refreshPrayerBadges } from "../lib/prayers";
import { studyNotebook, type PlanInvite } from "../lib/study-notebook";
import SharedReadingNotes from "./SharedReadingNotes";
import copy from "../lib/study-workspace-copy.json";
import proCopy from "../lib/pro-study-preview.json";

type Props = {
  language: Language;
  plan: number | null;
  initialInvitation?: string;
  initialTab?: "readings" | "notes";
  onClose: () => void;
  onReadPlan: (plan: number) => void;
  onNotebook: (invitation?: string) => void;
};
export default function ReadingTogether(props: Props) {
  const { userId } = useCommunity();
  return <Together key={userId} {...props} />;
}
function Together({
  language,
  plan,
  initialInvitation,
  initialTab = "readings",
  onClose,
  onReadPlan,
  onNotebook,
}: Props) {
  const { userId } = useCommunity();
  const c = copy[language],
    p = proCopy[language];
  const [invites, setInvites] = useState<PlanInvite[]>([]),
    [peers, setPeers] = useState<Friend[]>([]);
  const [selected, setSelected] = useState<PlanInvite | null>(null);
  const [tab, setTab] = useState<"readings" | "notes">(initialTab);
  const [openedPlan, setOpenedPlan] = useState<number | null>(null);
  const planRows = readingPlanGroups(invites, userId);
  const currentPlan = planRows.find(
    (row) => row.plan === (selected?.plan ?? openedPlan),
  );
  const [inviting, setInviting] = useState(plan !== null);
  const [invitePlan, setInvitePlan] = useState<number | null>(plan);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(false);
  const [friendsUnavailable, setFriendsUnavailable] = useState(false);
  const [options, setOptions] = useState(false),
    [leaving, setLeaving] = useState(false);
  const sequence = useRef(0);
  const inviteRequest = useRef<string | null>(null);
  const load = useCallback(async () => {
    const ticket = ++sequence.current;
    const data = await readingConnections(
      () => studyNotebook<PlanInvite[]>("invitations"),
      () => friends("list"),
    );
    if (ticket !== sequence.current) return data.invites;
    setInvites(data.invites);
    setPeers(data.peers);
    setFriendsUnavailable(data.friendsUnavailable);
    setSelected((old) =>
      old
        ? (data.invites.find(
            (i) => i.id === old.id && i.status === "accepted",
          ) ?? null)
        : null,
    );
    return data.invites;
  }, []);
  const run = useCallback(async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError(false);
    try {
      await task();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    let active = true;
    void load()
      .then((rows) => {
        if (active && initialInvitation)
          setSelected(
            rows.find(
              (i) => i.id === initialInvitation && i.status === "accepted",
            ) ?? null,
          );
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [initialInvitation, load]);
  useEffect(() => {
    if (busy || inviting) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void load().catch(() => {});
    }, 30000);
    return () => clearInterval(timer);
  }, [busy, inviting, load]);
  const beginInvite = () => {
    inviteRequest.current = null;
    setInviting(true);
    const nextPlan = selected?.plan ?? openedPlan ?? plan;
    setChosen(
      ownedReadingGroup(invites, nextPlan)
        ? []
        : peers
            .filter((peer) =>
              invites.some(
                (room) =>
                  !room.group &&
                  room.status === "accepted" &&
                  room.plan === nextPlan &&
                  room.peer === peer.peer,
              ),
            )
            .slice(0, 11)
            .map((peer) => peer.peer),
    );
    setInvitePlan(nextPlan);
    setError(false);
  };
  const inviteGroup =
    selected?.group && selected.owner && selected.plan === invitePlan
      ? selected
      : ownedReadingGroup(invites, invitePlan);
  const available = peers.filter(
    (peer) => !inviteGroup?.members?.some((m) => m.peer === peer.peer),
  );
  const places = 12 - (inviteGroup?.members?.length ?? 1);
  const send = () =>
    void run(async () => {
      if (invitePlan === null || !chosen.length) return;
      const result = await studyNotebook<{ id: string }>("invite_group", {
        request:
          inviteRequest.current ?? (inviteRequest.current = randomUUID()),
        plan: invitePlan,
        peers: chosen,
        ...(inviteGroup ? { invitation: inviteGroup.id } : {}),
      });
      const rows = await load();
      setSelected(rows.find((i) => i.id === result.id) ?? null);
      setInviting(false);
      setChosen([]);
      setTab("readings");
      refreshPrayerBadges();
    });
  const open = (invite: PlanInvite) => {
    setSelected(invite);
    setOpenedPlan(invite.plan);
    setTab("readings");
    setOptions(false);
    setLeaving(false);
  };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardLift>
        <View style={s.shade}>
          <View style={s.sheet}>
            <StudyHeader
              title={
                inviting
                  ? invitePlan === null
                    ? c.choosePlan
                    : c.invite
                  : c.readingTogether
              }
              closeLabel={p.close}
              onClose={onClose}
            />
            <SheetScroll contentContainerStyle={s.content}>
              {inviting ? (
                <>
                  <Button
                    secondary
                    icon="chevron-back"
                    title={c.back}
                    onPress={() => {
                      if (
                        invitePlan !== null &&
                        plan === null &&
                        !selected?.group
                      )
                        setInvitePlan(null);
                      else setInviting(false);
                    }}
                  />
                  {invitePlan === null ? (
                    p.planTitles.map((title, index) => (
                      <Pressable
                        key={index}
                        accessibilityRole="button"
                        onPress={() => {
                          setInvitePlan(index);
                          setChosen([]);
                          inviteRequest.current = null;
                        }}
                        style={s.row}
                      >
                        <Ionicons
                          name="book-outline"
                          size={21}
                          color={colors.goldInk}
                        />
                        <Text style={s.rowTitle}>{title}</Text>
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={colors.muted}
                        />
                      </Pressable>
                    ))
                  ) : (
                    <>
                      <Text style={s.planTitle}>
                        {p.planTitles[invitePlan]}
                      </Text>
                      <Body small>{c.groupConsent}</Body>
                      <Body small>{c.groupLimit}</Body>
                      {available.map((peer) => (
                        <Pressable
                          key={peer.peer}
                          accessibilityRole="checkbox"
                          accessibilityState={{
                            checked: chosen.includes(peer.peer),
                            disabled:
                              busy ||
                              (!chosen.includes(peer.peer) &&
                                chosen.length >= places),
                          }}
                          disabled={
                            busy ||
                            (!chosen.includes(peer.peer) &&
                              chosen.length >= places)
                          }
                          onPress={() =>
                            setChosen((old) =>
                              old.includes(peer.peer)
                                ? old.filter((id) => id !== peer.peer)
                                : [...old, peer.peer],
                            )
                          }
                          style={s.row}
                        >
                          <Ionicons
                            name="person-circle-outline"
                            size={30}
                            color={colors.goldInk}
                          />
                          <Text style={s.rowTitle}>{peer.name}</Text>
                          <Ionicons
                            name={
                              chosen.includes(peer.peer)
                                ? "checkmark-circle"
                                : "ellipse-outline"
                            }
                            size={23}
                            color={
                              chosen.includes(peer.peer)
                                ? colors.goldInk
                                : colors.muted
                            }
                          />
                        </Pressable>
                      ))}
                      {!busy && !available.length && (
                        <Body small>
                          {peers.length ? c.noMorePartners : c.friendsEmpty}
                        </Body>
                      )}
                      <Button
                        icon="paper-plane-outline"
                        title={c.sendInvitations}
                        disabled={busy || !chosen.length}
                        loading={busy}
                        onPress={send}
                      />
                    </>
                  )}
                </>
              ) : (
                <>
                  {(selected || currentPlan) && (
                    <>
                      <View style={s.toolbar}>
                        <Button
                          secondary
                          icon="chevron-back"
                          title={c.allSharedPlans}
                          onPress={() => {
                            setSelected(null);
                            setOpenedPlan(null);
                            setOptions(false);
                            setLeaving(false);
                          }}
                        />
                        {selected && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={c.planOptions}
                            accessibilityState={{ expanded: options }}
                            onPress={() => setOptions(!options)}
                            style={s.icon}
                          >
                            <Ionicons
                              name="ellipsis-horizontal"
                              size={22}
                              color={colors.muted}
                            />
                          </Pressable>
                        )}
                      </View>
                      <Text style={s.planTitle}>
                        {p.planTitles[selected?.plan ?? currentPlan!.plan]}
                      </Text>
                      <Text style={s.caption}>
                        {selected
                          ? selected.group
                            ? c.readingGroup
                            : selected.name
                          : currentPlan?.people
                              .map((person) => person.name)
                              .join(", ")}
                      </Text>
                    </>
                  )}
                  <View style={s.tabs}>
                    {(
                      [
                        ["readings", c.sharedReading],
                        ["notes", c.sharedNotes],
                      ] as const
                    ).map(([id, title]) => (
                      <Pressable
                        key={id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: tab === id }}
                        onPress={() => setTab(id)}
                        style={[s.tab, tab === id && s.tabOn]}
                      >
                        <Text style={[s.tabText, tab === id && s.tabTextOn]}>
                          {title}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  {tab === "notes" && (selected || !currentPlan) ? (
                    <SharedReadingNotes
                      key={selected?.id ?? "all"}
                      language={language}
                      room={selected}
                      rooms={invites}
                      onNotebook={() => onNotebook(selected?.id)}
                      onPublic={onClose}
                    />
                  ) : selected ? (
                    <>
                      {selected.group && (
                        <View style={{ gap: 4 }}>
                          {selected.members?.map((member) => (
                            <View style={s.memberRow} key={member.peer}>
                              <Ionicons
                                name="person-outline"
                                size={18}
                                color={colors.goldInk}
                              />
                              <Text style={s.rowTitle}>{member.name}</Text>
                              <Text style={s.caption}>
                                {member.status === "pending"
                                  ? c.pending
                                  : c.joined}
                              </Text>
                            </View>
                          ))}
                        </View>
                      )}
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => onReadPlan(selected.plan)}
                        style={s.row}
                      >
                        <Ionicons
                          name="book-outline"
                          size={21}
                          color={colors.goldInk}
                        />
                        <Text style={s.rowTitle}>{p.continue}</Text>
                        <Ionicons
                          name="arrow-forward"
                          size={19}
                          color={colors.goldInk}
                        />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setTab("notes")}
                        style={s.row}
                      >
                        <Ionicons
                          name="chatbubbles-outline"
                          size={21}
                          color={colors.goldInk}
                        />
                        <Text style={s.rowTitle}>{c.openSharedNotes}</Text>
                        <Ionicons
                          name="chevron-forward"
                          size={18}
                          color={colors.muted}
                        />
                      </Pressable>
                      {(!selected.group || selected.owner) && (
                        <Button
                          secondary
                          icon="person-add-outline"
                          title={
                            selected.group
                              ? c.inviteAnother
                              : c.startReadingGroup
                          }
                          onPress={beginInvite}
                        />
                      )}
                      {options && (
                        <>
                          <Button
                            secondary
                            title={c.leave}
                            onPress={() => setLeaving(true)}
                          />
                          {leaving && (
                            <>
                              <Body small>
                                {selected.group
                                  ? c.leaveGroupConfirm
                                  : c.leaveConfirm}
                              </Body>
                              <View style={s.toolbar}>
                                <Button
                                  secondary
                                  title={c.keepReading}
                                  onPress={() => setLeaving(false)}
                                />
                                <Button
                                  title={c.leave}
                                  disabled={busy}
                                  onPress={() =>
                                    void run(async () => {
                                      await studyNotebook("leave", {
                                        invitation: selected.id,
                                      });
                                      setSelected(null);
                                      setLeaving(false);
                                      setOptions(false);
                                      await load();
                                    })
                                  }
                                />
                              </View>
                            </>
                          )}
                        </>
                      )}
                    </>
                  ) : currentPlan ? (
                    <>
                      {tab === "readings" && (
                        <Button
                          secondary
                          icon="book-outline"
                          title={p.continue}
                          onPress={() => onReadPlan(currentPlan.plan)}
                        />
                      )}
                      <Body small>{c.chooseReadingRoom}</Body>
                      {currentPlan.rooms
                        .filter(
                          (room) =>
                            tab === "readings" || room.status === "accepted",
                        )
                        .map((invite) => (
                          <View style={s.room} key={invite.id}>
                            {invite.status === "pending" && (
                              <Text style={s.planTitle}>
                                {invite.group
                                  ? invite.name
                                    ? `${c.readingGroup} · ${invite.name}`
                                    : c.readingGroup
                                  : invite.name}
                              </Text>
                            )}
                            {invite.status === "accepted" ? (
                              <Button
                                secondary
                                title={
                                  invite.group
                                    ? invite.name
                                      ? `${c.readingGroup} · ${invite.name}`
                                      : c.readingGroup
                                    : invite.name
                                }
                                icon="people-outline"
                                onPress={() => {
                                  const nextTab = tab;
                                  open(invite);
                                  setTab(nextTab);
                                }}
                              />
                            ) : invite.outgoing ? (
                              <View style={s.toolbar}>
                                <Body small>{c.pending}</Body>
                                <Button
                                  secondary
                                  title={c.cancelInvite}
                                  disabled={busy}
                                  onPress={() =>
                                    void run(async () => {
                                      await studyNotebook("leave", {
                                        invitation: invite.id,
                                      });
                                      await load();
                                    })
                                  }
                                />
                              </View>
                            ) : (
                              <>
                                <Body small>
                                  {invite.group ? c.groupConsent : c.consent}
                                </Body>
                                <View style={s.toolbar}>
                                  <Button
                                    title={c.accept}
                                    disabled={busy}
                                    onPress={() =>
                                      void run(async () => {
                                        await studyNotebook("respond", {
                                          invitation: invite.id,
                                          response: "accepted",
                                        });
                                        const rows = await load();
                                        const accepted = rows.find(
                                          (i) => i.id === invite.id,
                                        );
                                        if (accepted) open(accepted);
                                        refreshPrayerBadges();
                                      })
                                    }
                                  />
                                  <Button
                                    secondary
                                    title={c.decline}
                                    disabled={busy}
                                    onPress={() =>
                                      void run(async () => {
                                        await studyNotebook("respond", {
                                          invitation: invite.id,
                                          response: "declined",
                                        });
                                        await load();
                                        refreshPrayerBadges();
                                      })
                                    }
                                  />
                                </View>
                              </>
                            )}
                          </View>
                        ))}
                      {currentPlan.rooms.filter(
                        (room) => room.status === "accepted",
                      ).length === 0 &&
                        tab === "notes" && (
                          <Body small>{c.noAcceptedReading}</Body>
                        )}
                      {currentPlan.rooms.some(
                        (room) => !room.group && room.status === "accepted",
                      ) && (
                        <>
                          <Body small>{c.earlierPrivateReadings}</Body>
                          <Button
                            secondary
                            icon="people-outline"
                            title={c.startReadingGroup}
                            onPress={beginInvite}
                          />
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <Button
                        secondary
                        icon="person-add-outline"
                        title={c.inviteSomeone}
                        onPress={beginInvite}
                      />
                      {planRows.map((row) => (
                        <View style={s.invitation} key={row.plan}>
                          <Text style={s.planTitle}>
                            {p.planTitles[row.plan]}
                          </Text>
                          <Text style={s.caption}>
                            {row.people
                              .map((person) =>
                                person.status === "pending"
                                  ? `${person.name} (${c.pending})`
                                  : person.name,
                              )
                              .join(", ")}
                          </Text>
                          <Button
                            secondary
                            title={c.openReading}
                            icon="people-outline"
                            onPress={() => {
                              setOpenedPlan(row.plan);
                              const only =
                                row.rooms.length === 1 &&
                                row.rooms[0].status === "accepted"
                                  ? row.rooms[0]
                                  : null;
                              setSelected(only);
                              setOptions(false);
                              setLeaving(false);
                            }}
                          />
                        </View>
                      ))}
                      {!busy && !error && !invites.length && (
                        <Body small>{c.noInvites}</Body>
                      )}
                    </>
                  )}
                </>
              )}
              {friendsUnavailable && <Body small>{c.friendsUnavailable}</Body>}
              {busy && !inviting && (
                <ActivityIndicator color={colors.goldInk} />
              )}
              {error && (
                <>
                  <Body small>{c.loadError}</Body>
                  <Button
                    secondary
                    title={c.tryAgain}
                    onPress={() => void run(load)}
                  />
                </>
              )}
            </SheetScroll>
          </View>
        </View>
      </KeyboardLift>
    </Modal>
  );
}
const s = StyleSheet.create({
  shade: {
    flex: 1,
    padding: 18,
    justifyContent: "center",
    backgroundColor: "#0009",
  },
  sheet: {
    maxHeight: "90%",
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
    backgroundColor: colors.paper,
    borderRadius: 24,
    padding: 20,
  },
  content: { paddingVertical: 12, gap: 16 },
  tabs: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  tab: {
    flex: 1,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
    paddingVertical: 10,
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
  },
  tabOn: { borderBottomColor: colors.goldInk },
  tabText: { fontSize: 16, color: colors.muted },
  tabTextOn: { color: colors.ink, fontWeight: "600" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  rowTitle: { flex: 1, fontSize: 16, lineHeight: 23, color: colors.ink },
  planTitle: {
    color: colors.ink,
    fontSize: 20,
    lineHeight: 28,
    fontWeight: "600",
  },
  caption: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  icon: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  invitation: {
    gap: 10,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  room: { gap: 8, paddingVertical: 6 },
  memberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
});
