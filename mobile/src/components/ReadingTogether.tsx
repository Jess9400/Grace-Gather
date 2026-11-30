import {
  readingConnections,
  availableReadingPeers,
} from "../lib/reading-connections";
import { refreshPrayerBadges } from "../lib/prayers";
import SharedNoteThread from "./SharedNoteThread";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { Ionicons } from "@expo/vector-icons";
import { StudyAction as Button, StudyHeader } from "./StudyControls";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Modal,
  View,
  Pressable,
  Text,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
} from "react-native";
import { Body, colors } from "./quiet-ui";
import type { Language } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import { friends, type Friend } from "../lib/friends";
import { readingPlanLength } from "../lib/reading-plans";
import {
  studyNotebook,
  type PlanInvite,
  type SharedStudyNote,
  type StudyNote,
} from "../lib/study-notebook";
import copy from "../lib/study-workspace-copy.json";
import proCopy from "../lib/pro-study-preview.json";
export default function ReadingTogether(props: {
  language: Language;
  plan: number | null;
  initialInvitation?: string;
  onClose: () => void;
  onReadPlan: (plan: number) => void;
  onChoosePlan?: () => void;
}) {
  const { userId } = useCommunity();
  return <Together key={userId} {...props} />;
}
function Together({
  language,
  plan,
  initialInvitation,
  onClose,
  onReadPlan,
  onChoosePlan,
}: {
  language: Language;
  plan: number | null;
  initialInvitation?: string;
  onClose: () => void;
  onReadPlan: (plan: number) => void;
  onChoosePlan?: () => void;
}) {
  const c = copy[language];
  const p = proCopy[language];
  const [invites, setInvites] = useState<PlanInvite[]>([]);
  const [peers, setPeers] = useState<Friend[]>([]);
  const [selected, setSelected] = useState<PlanInvite | null>(null);
  const [notes, setNotes] = useState<SharedStudyNote[]>([]);
  const [privateNotes, setPrivateNotes] = useState<StudyNote[] | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [friendsUnavailable, setFriendsUnavailable] = useState(false);
  const [invitedName, setInvitedName] = useState("");
  const load = useCallback(async () => {
    const data = await readingConnections(
      () => studyNotebook<PlanInvite[]>("invitations"),
      () => friends("list"),
    );
    setInvites(data.invites);
    setPeers(data.peers);
    setFriendsUnavailable(data.friendsUnavailable);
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
    void readingConnections(
      () => studyNotebook<PlanInvite[]>("invitations"),
      () => friends("list"),
    )
      .then(({ invites: rows, peers: people, friendsUnavailable }) => {
        if (active) {
          setInvites(rows);
          setFriendsUnavailable(friendsUnavailable);
          const invited = rows.find(
            (row) => row.id === initialInvitation && row.status === "accepted",
          );
          if (invited) {
            setSelected(invited);
            void studyNotebook<SharedStudyNote[]>("shared", {
              invitation: invited.id,
            })
              .then(setNotes)
              .catch(() => setError(true));
          }
          setPeers(people);
        }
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
  }, [initialInvitation]);
  useEffect(() => {
    let active = true;
    const timer = setInterval(() => {
      if (AppState.currentState !== "active" || busy) return;
      void studyNotebook<PlanInvite[]>("invitations")
        .then((rows) => {
          if (active) {
            setInvites(rows);
            if (
              selected &&
              !rows.some(
                (row) => row.id === selected.id && row.status === "accepted",
              )
            ) {
              setSelected(null);
              setNotes([]);
            }
          }
        })
        .catch(() => {});
      if (selected)
        void studyNotebook<SharedStudyNote[]>("shared", {
          invitation: selected.id,
        })
          .then((rows) => {
            if (active) {
              setNotes(rows);
              setMore(rows.length === 50);
            }
          })
          .catch(() => {});
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selected, busy]);
  const targetPlan = selected?.plan ?? plan;
  const availablePeers = availableReadingPeers(targetPlan, peers, invites);
  const invitePeer = (peer: Friend) =>
    void run(async () => {
      if (targetPlan === null) return;
      await studyNotebook("invite", { peer: peer.peer, plan: targetPlan });
      setInvitedName(peer.name);
      await load();
      refreshPrayerBadges();
    });
  async function open(invite: PlanInvite, offset = 0) {
    const rows = await studyNotebook<SharedStudyNote[]>("shared", {
      invitation: invite.id,
      offset,
    });
    setSelected(invite);
    setInviteOpen(false);
    setOptionsOpen(false);
    setLeaving(false);
    setNotes((old) => (offset ? [...old, ...rows] : rows));
    setMore(rows.length === 50);
    setPrivateNotes(null);
  }
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardLift>
        <View style={s.shade}>
          <View style={s.sheet}>
            <StudyHeader
              title={c.sharedReading}
              closeLabel={p.close}
              onClose={onClose}
            />
            <SheetScroll contentContainerStyle={s.content}>
              {selected ? (
                <>
                  <View style={s.toolbar}>
                    <Button
                      secondary
                      icon="chevron-back"
                      title={c.allSharedPlans}
                      onPress={() => {
                        setSelected(null);
                        setPrivateNotes(null);
                      }}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={c.planOptions}
                      accessibilityState={{ expanded: optionsOpen }}
                      onPress={() => setOptionsOpen(!optionsOpen)}
                      style={{
                        width: 44,
                        height: 44,
                        justifyContent: "center",
                        alignItems: "center",
                      }}
                    >
                      <Ionicons
                        name="ellipsis-horizontal"
                        size={22}
                        color={colors.muted}
                      />
                    </Pressable>
                  </View>
                  <View style={s.roomIdentity}>
                    <Text style={s.planTitle}>
                      {p.planTitles[selected.plan]}
                    </Text>
                    <Text style={s.gold}>{c.partnerLabel}</Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                    >
                      <View style={s.partners}>
                        {invites
                          .filter(
                            (row) =>
                              row.plan === selected.plan &&
                              row.status === "accepted",
                          )
                          .map((row) => (
                            <Pressable
                              key={row.id}
                              accessibilityRole="button"
                              accessibilityState={{
                                selected: row.id === selected.id,
                              }}
                              onPress={() => void run(() => open(row))}
                              disabled={busy}
                              style={[
                                s.partner,
                                row.id === selected.id && s.partnerSelected,
                              ]}
                            >
                              <Text
                                style={[
                                  s.partnerText,
                                  row.id === selected.id &&
                                    s.partnerTextSelected,
                                ]}
                              >
                                {row.name}
                              </Text>
                            </Pressable>
                          ))}
                      </View>
                    </ScrollView>
                    <Button
                      secondary
                      icon="person-add-outline"
                      title={c.inviteAnother}
                      onPress={() => setInviteOpen(!inviteOpen)}
                    />
                    {inviteOpen && (
                      <View style={s.inviteList}>
                        <Body small>{c.invitePlanHint}</Body>
                        {availablePeers.map((peer) => (
                          <View key={peer.id} style={s.person}>
                            <Text style={[s.title, { flex: 1 }]}>
                              {peer.name}
                            </Text>
                            <Button
                              secondary
                              title={c.inviteAction}
                              disabled={busy}
                              onPress={() => invitePeer(peer)}
                            />
                          </View>
                        ))}
                        {!availablePeers.length && !friendsUnavailable && (
                          <Body small>
                            {peers.length ? c.noMorePartners : c.friendsEmpty}
                          </Body>
                        )}
                      </View>
                    )}
                    <Body small>
                      {c.roomPrivacy.replace("{name}", selected.name)}
                    </Body>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={p.continue}
                    onPress={() => onReadPlan(selected.plan)}
                    style={s.continueRow}
                  >
                    <Ionicons
                      name="book-outline"
                      size={18}
                      color={colors.goldInk}
                    />
                    <Text style={[s.text, { flex: 1 }]}>{p.continue}</Text>
                    <Ionicons
                      name="arrow-forward"
                      size={18}
                      color={colors.goldInk}
                    />
                  </Pressable>
                  <View style={s.toolbar}>
                    <Text style={s.title}>{c.sharedNotes}</Text>
                    <Button
                      secondary
                      icon="add"
                      title={c.shareNoteAction}
                      disabled={busy}
                      onPress={() =>
                        void run(async () =>
                          setPrivateNotes(
                            (await studyNotebook<StudyNote[]>("notes")).filter(
                              (note) =>
                                note.kind !== "plan" ||
                                note.context_id === String(selected.plan),
                            ),
                          ),
                        )
                      }
                    />
                  </View>
                  {notes.map((note) => (
                    <View key={note.id} style={s.note}>
                      <View style={s.authorRow}>
                        <View style={s.noteAvatar}>
                          <Text style={s.gold}>
                            {Array.from(note.name.trim())[0] ?? "?"}
                          </Text>
                        </View>
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={s.noteAuthor}>{note.name}</Text>
                          <Text style={s.gold}>{note.reference}</Text>
                        </View>
                      </View>
                      <Body>{note.body}</Body>
                      <SharedNoteThread
                        key={`${selected.id}:${note.id}`}
                        note={note}
                        onUnshare={
                          note.mine
                            ? () =>
                                void run(async () => {
                                  await studyNotebook("unshare", {
                                    invitation: selected.id,
                                    note: note.id,
                                  });
                                  await open(selected);
                                })
                            : undefined
                        }
                        invitation={selected.id}
                        language={language}
                        onPublic={onClose}
                      />
                    </View>
                  ))}
                  {!notes.length && !busy && <Body>{c.emptyShared}</Body>}
                  {more && (
                    <Button
                      secondary
                      title={c.more}
                      disabled={busy}
                      onPress={() =>
                        void run(() => open(selected, notes.length))
                      }
                    />
                  )}
                  {privateNotes?.map((note) => (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      key={note.id ?? note.verse}
                      style={s.note}
                      onPress={() =>
                        void run(async () => {
                          await studyNotebook("share", {
                            invitation: selected.id,
                            verse: note.verse,
                            kind: note.kind,
                            context: note.context_id,
                          });
                          await open(selected);
                        })
                      }
                    >
                      <Text style={s.gold}>{note.reference}</Text>
                      <Text style={s.text} numberOfLines={2}>
                        {note.body}
                      </Text>
                      <Text style={s.gold}>{c.share} →</Text>
                    </Pressable>
                  ))}
                  {privateNotes?.length === 0 && <Body>{c.emptyNotes}</Body>}

                  {optionsOpen && (
                    <View style={s.inviteList}>
                      <Button
                        secondary
                        title={c.leave}
                        disabled={busy}
                        onPress={() => setLeaving(true)}
                      />
                      {leaving && (
                        <View style={s.inviteList}>
                          <Body small>{c.leaveConfirm}</Body>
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
                                  await load();
                                })
                              }
                            />
                          </View>
                        </View>
                      )}
                    </View>
                  )}
                </>
              ) : (
                <>
                  <Body small>{c.invitePlanHint}</Body>
                  {invites
                    .filter((invite) => plan === null || invite.plan === plan)
                    .map((invite) => (
                      <View key={invite.id} style={s.note}>
                        <View style={s.person}>
                          <View style={s.personIcon}>
                            <Ionicons
                              name="person-outline"
                              size={22}
                              color={colors.goldInk}
                            />
                          </View>
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={s.title}>
                              {invite.status === "pending" && !invite.outgoing
                                ? c.invitedYou
                                    .replace("{name}", invite.name)
                                    .replace(
                                      "{plan}",
                                      p.planTitles[invite.plan] ?? "",
                                    )
                                : invite.name}
                            </Text>
                            <Text style={s.gold}>
                              {invite.status === "pending" && !invite.outgoing
                                ? `${readingPlanLength(invite.plan)} ${p.days} · 5–10 min`
                                : p.planTitles[invite.plan]}
                            </Text>
                          </View>
                        </View>
                        {invite.status === "accepted" ? (
                          <Button
                            secondary
                            title={c.openSharedNotes}
                            icon="chatbubbles-outline"
                            disabled={busy}
                            onPress={() => void run(() => open(invite))}
                          />
                        ) : invite.outgoing ? (
                          <>
                            <View style={s.pending}>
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
                          </>
                        ) : (
                          <>
                            <Button
                              title={c.accept}
                              disabled={busy}
                              onPress={() =>
                                void run(async () => {
                                  await studyNotebook("respond", {
                                    invitation: invite.id,
                                    response: "accepted",
                                  });
                                  await load();
                                  await open({ ...invite, status: "accepted" });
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
                                })
                              }
                            />
                          </>
                        )}
                      </View>
                    ))}
                  {plan === null && !busy && !error && (
                    <>
                      {!invites.length && <Body>{c.noInvites}</Body>}
                      {onChoosePlan && (
                        <Button
                          secondary
                          icon="person-add-outline"
                          title={c.inviteAnother}
                          onPress={onChoosePlan}
                        />
                      )}
                    </>
                  )}
                  {plan !== null && availablePeers.length > 0 && (
                    <>
                      <Text style={s.title}>{c.inviteAnother}</Text>
                      {availablePeers.map((peer) => (
                        <View key={peer.id} style={s.person}>
                          <View style={s.personIcon}>
                            <Ionicons
                              name="person-outline"
                              size={21}
                              color={colors.goldInk}
                            />
                          </View>
                          <Text style={[s.title, { flex: 1 }]}>
                            {peer.name}
                          </Text>
                          <Button
                            secondary
                            icon="paper-plane-outline"
                            title={c.inviteAction}
                            disabled={busy}
                            onPress={() => invitePeer(peer)}
                          />
                        </View>
                      ))}
                    </>
                  )}
                  {plan !== null &&
                    !busy &&
                    !friendsUnavailable &&
                    peers.length === 0 && <Body small>{c.friendsEmpty}</Body>}
                </>
              )}
              {!!invitedName && (
                <Body small>
                  {c.inviteSent} · {invitedName}
                </Body>
              )}
              {friendsUnavailable && <Body small>{c.friendsUnavailable}</Body>}
              {busy && <ActivityIndicator color={colors.goldInk} />}
              {error && (
                <>
                  <Body>{c.loadError}</Body>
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
  content: { paddingVertical: 12, gap: 18 },
  roomIdentity: { gap: 12 },
  continueRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 52,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  authorRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  noteAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.pale,
  },
  noteAuthor: { color: colors.ink, fontSize: 14, fontWeight: "600" },
  partners: { flexDirection: "row", gap: 8 },
  partner: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: colors.white,
    justifyContent: "center",
  },
  partnerSelected: { backgroundColor: colors.green },
  partnerText: { fontSize: 16, color: colors.ink },
  partnerTextSelected: { color: colors.paper, fontWeight: "600" },
  planTitle: {
    color: colors.ink,
    fontSize: 22,
    lineHeight: 29,
    fontWeight: "600",
  },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  inviteList: { gap: 8 },
  person: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
  },
  personIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  pending: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    flexWrap: "wrap",
  },
  title: { color: colors.ink, fontSize: 19, fontWeight: "600" },
  note: {
    padding: 17,
    borderBottomWidth: 1,
    borderColor: colors.line,
    gap: 10,
  },
  text: { color: colors.ink, fontSize: 16, lineHeight: 25 },
  gold: { color: colors.goldInk, fontSize: 14 },
});
