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
import { NoteBox } from "./NoteBox";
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
import { SharedNoteMenuHost } from "./SharedNoteMenu";
import copy from "../lib/study-workspace-copy.json";
import proCopy from "../lib/pro-study-preview.json";

/** Who a reading is shared with: each person's initial in a gold ring. */
function Rings({ names }: { names: string[] }) {
  return (
    <View
      style={s.rings}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {names.length ? (
        names.slice(0, 3).map((name, index) => (
          <View key={index} style={[s.ring, index > 0 && s.ringNext]}>
            <Text style={s.ringText}>
              {(Array.from(name.trim())[0] ?? "·").toUpperCase()}
            </Text>
          </View>
        ))
      ) : (
        <View style={s.ring}>
          <Ionicons name="people-outline" size={18} color={colors.goldInk} />
        </View>
      )}
    </View>
  );
}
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
  const planRows = readingPlanGroups(invites, userId);
  const [inviting, setInviting] = useState(plan !== null);
  const [invitePlan, setInvitePlan] = useState<number | null>(plan);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(false);
  const [friendsUnavailable, setFriendsUnavailable] = useState(false);
  const [options, setOptions] = useState(false),
    [leaving, setLeaving] = useState(false);
  const [menuTop, setMenuTop] = useState(0);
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
    const nextPlan = selected?.plan ?? plan;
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
  // The other people in a shared reading, for its rings and caption.
  const peopleOf = (invite: PlanInvite) =>
    invite.group
      ? (invite.members ?? [])
          .filter((member) => member.peer !== userId)
          .map((member) => member.name)
      : [invite.name];
  const open = (invite: PlanInvite) => {
    setSelected(invite);
    setOptions(false);
    setLeaving(false);
  };
  const joinedNames = selected?.members
    ?.filter((member) => member.status === "accepted")
    .map((member) => member.name)
    .join(", ");
  const pendingNames = selected?.members
    ?.filter((member) => member.status === "pending")
    .map((member) => member.name)
    .join(", ");
  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={options ? () => setOptions(false) : onClose}
    >
      <KeyboardLift>
        <SharedNoteMenuHost style={s.shade}>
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
            {!inviting && selected && (
              <View
                style={[s.toolbar, s.planToolbar]}
                onLayout={({ nativeEvent: { layout } }) =>
                  setMenuTop(layout.y + layout.height)
                }
              >
                <Button
                  secondary
                  icon="chevron-back"
                  title={c.allSharedPlans}
                  onPress={() => {
                    setSelected(null);
                    setLeaving(false);
                  }}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={c.planOptions}
                  accessibilityState={{ expanded: options }}
                  onPress={() => {
                    setLeaving(false);
                    setOptions(true);
                  }}
                  style={s.icon}
                >
                  <Ionicons
                    name="ellipsis-horizontal"
                    size={22}
                    color={colors.muted}
                  />
                </Pressable>
              </View>
            )}
            <SheetScroll
              key={inviting ? "invite" : (selected?.id ?? tab)}
              contentContainerStyle={s.content}
            >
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
                    <View style={s.list}>
                      {p.planTitles.map((title, index) => (
                        <Pressable
                          key={index}
                          accessibilityRole="button"
                          onPress={() => {
                            setInvitePlan(index);
                            setChosen([]);
                            inviteRequest.current = null;
                          }}
                          style={({ pressed }) => [s.row, pressed && s.pressed]}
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
                      ))}
                    </View>
                  ) : (
                    <>
                      <Text style={s.planTitle}>
                        {p.planTitles[invitePlan]}
                      </Text>
                      <Body small>{c.groupConsent}</Body>
                      <Body small>{c.groupLimit}</Body>
                      <View style={s.list}>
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
                            style={[
                              s.row,
                              chosen.includes(peer.peer) && s.rowChosen,
                            ]}
                          >
                            <Rings names={[peer.name]} />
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
                      </View>
                      {!busy && !available.length && (
                        <Body small>
                          {peers.length ? c.noMorePartners : c.friendsEmpty}
                        </Body>
                      )}
                      <Button
                        wide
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
                  {selected && (
                    <View style={s.cardRow}>
                      <Rings names={peopleOf(selected)} />
                      <View style={s.cardText}>
                        <Text style={s.planTitle}>
                          {p.planTitles[selected.plan]}
                        </Text>
                        <Text style={s.caption}>
                          {selected.group
                            ? joinedNames || c.readingGroup
                            : selected.name}
                        </Text>
                        {!!pendingNames && (
                          <Text style={s.caption}>
                            {c.pending} · {pendingNames}
                          </Text>
                        )}
                      </View>
                    </View>
                  )}
                  {!selected && (
                    <View style={s.tabs} accessibilityRole="tablist">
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
                          <Text
                            numberOfLines={1}
                            style={[s.tabText, tab === id && s.tabTextOn]}
                          >
                            {title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                  {!selected && tab === "notes" ? (
                    <SharedReadingNotes
                      key="all"
                      language={language}
                      room={null}
                      rooms={invites}
                      onOpenPlan={open}
                      onPublic={onClose}
                    />
                  ) : selected ? (
                    <>
                      {leaving && (
                        <NoteBox>
                          <Body small>
                            {selected.group
                              ? c.leaveGroupConfirm
                              : c.leaveConfirm}
                          </Body>
                          <View style={s.answer}>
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
                                  await load();
                                })
                              }
                            />
                          </View>
                        </NoteBox>
                      )}
                      <Button
                        wide
                        icon="book-outline"
                        title={p.continue}
                        onPress={() => onReadPlan(selected.plan)}
                      />
                      <Text style={s.cardTitle}>{c.sharedNotes}</Text>
                      <SharedReadingNotes
                        key={selected.id}
                        language={language}
                        room={selected}
                        rooms={invites}
                        onPublic={onClose}
                      />
                    </>
                  ) : (
                    <>
                      {planRows.map((row) =>
                        row.rooms
                          .filter(
                            (invite) =>
                              invite.group ||
                              invite.status === "pending" ||
                              !row.rooms.some(
                                (room) =>
                                  room.group && room.status === "accepted",
                              ),
                          )
                          .map((invite) => {
                            const plan = p.planTitles[row.plan];
                            const people = peopleOf(invite);
                            const who = invite.group
                              ? [c.readingGroup, people.join(", ")]
                                  .filter(Boolean)
                                  .join(" · ")
                              : invite.name;
                            // A shared reading: one card, opened with a tap.
                            if (invite.status === "accepted")
                              return (
                                <Pressable
                                  key={invite.id}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${plan}, ${who}`}
                                  onPress={() => open(invite)}
                                  style={({ pressed }) => pressed && s.pressed}
                                >
                                  <NoteBox style={s.cardRow}>
                                    <Rings names={people} />
                                    <View style={s.cardText}>
                                      <Text style={s.cardTitle}>{plan}</Text>
                                      <Text style={s.caption} numberOfLines={2}>
                                        {who}
                                      </Text>
                                    </View>
                                    <Ionicons
                                      name="chevron-forward"
                                      size={18}
                                      color={colors.goldInk}
                                    />
                                  </NoteBox>
                                </Pressable>
                              );
                            // An invitation the person sent, still unanswered.
                            if (invite.outgoing)
                              return (
                                <NoteBox key={invite.id}>
                                  <View style={s.cardRow}>
                                    <Rings names={people} />
                                    <View style={s.cardText}>
                                      <Text style={s.cardTitle}>{plan}</Text>
                                      <Text style={s.caption} numberOfLines={2}>
                                        {who} · {c.pending}
                                      </Text>
                                    </View>
                                  </View>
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
                                </NoteBox>
                              );
                            // An invitation to answer: a gold edge sets it apart.
                            return (
                              <NoteBox key={invite.id} style={s.invited}>
                                <View style={s.cardRow}>
                                  <Rings names={[invite.name]} />
                                  <View style={s.cardText}>
                                    {invite.group && (
                                      <Text style={s.eyebrow}>
                                        {c.readingGroup}
                                      </Text>
                                    )}
                                    <Text style={s.cardTitle}>
                                      {c.invitedYou
                                        .replace("{name}", invite.name)
                                        .replace("{plan}", plan)}
                                    </Text>
                                  </View>
                                </View>
                                <Body small>
                                  {invite.group ? c.groupConsent : c.consent}
                                </Body>
                                <View style={s.answer}>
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
                              </NoteBox>
                            );
                          }),
                      )}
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
            {/* Inviting is the one main action here, so it stays in view
                under the list however long the list grows. */}
            {!inviting && !selected && tab === "readings" && (
              <View style={s.footer}>
                <Button
                  wide
                  icon="person-add-outline"
                  title={c.inviteSomeone}
                  onPress={beginInvite}
                />
              </View>
            )}
            {options && !inviting && selected && (
              <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <Pressable
                  accessible={false}
                  importantForAccessibility="no"
                  style={StyleSheet.absoluteFill}
                  onPress={() => setOptions(false)}
                />
                <View
                  accessibilityViewIsModal
                  style={[s.menu, { top: menuTop }]}
                >
                  {(!selected.group || selected.owner) && (
                    <Button
                      secondary
                      icon="person-add-outline"
                      title={
                        selected.group ? c.inviteAnother : c.startReadingGroup
                      }
                      onPress={() => {
                        setOptions(false);
                        beginInvite();
                      }}
                    />
                  )}
                  <Button
                    secondary
                    icon="exit-outline"
                    title={c.leave}
                    onPress={() => {
                      setOptions(false);
                      setLeaving(true);
                    }}
                  />
                </View>
              </View>
            )}
          </View>
        </SharedNoteMenuHost>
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
  // The same pill tabs as the Bible Study page.
  tabs: {
    flexDirection: "row",
    gap: 4,
    padding: 4,
    borderRadius: 999,
    backgroundColor: colors.white,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  tabOn: { backgroundColor: colors.green },
  tabText: { fontSize: 15, fontWeight: "500", color: colors.muted },
  tabTextOn: { color: colors.paper, fontWeight: "600" },
  list: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "transparent",
    backgroundColor: colors.white,
  },
  rowChosen: { borderColor: colors.gold },
  rowTitle: { flex: 1, fontSize: 16, lineHeight: 23, color: colors.ink },
  rings: { flexDirection: "row", alignItems: "center" },
  ring: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.gold,
    backgroundColor: colors.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  ringNext: { marginLeft: -14 },
  ringText: { color: colors.goldInk, fontSize: 16, fontWeight: "600" },
  cardRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  cardText: { flex: 1, minWidth: 0, gap: 2 },
  cardTitle: {
    color: colors.ink,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: "600",
  },
  eyebrow: {
    color: colors.goldInk,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  invited: { borderColor: colors.gold },
  answer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    flexWrap: "wrap",
  },
  footer: { paddingTop: 14 },
  pressed: { opacity: 0.7 },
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
  planToolbar: { marginTop: 12, marginBottom: 4 },
  icon: {
    width: 44,
    height: 44,
    justifyContent: "center",
    alignItems: "center",
  },
  menu: {
    position: "absolute",
    right: 20,
    width: 240,
    maxWidth: "88%",
    padding: 8,
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    elevation: 6,
    boxShadow: "0 8px 24px #0005",
  },
});
