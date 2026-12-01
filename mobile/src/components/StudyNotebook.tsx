import { eligibleNotePartners } from "../lib/reading-connections";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { StudyAction as Button, StudyHeader } from "./StudyControls";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  Modal,
  View,
  TextInput,
  Pressable,
  Text,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from "react-native";
import { Body, colors } from "./quiet-ui";
import SharedNoteThread from "./SharedNoteThread";
import { NoteBox } from "./NoteBox";
import { collaborationCopy } from "../lib/study-collaboration-copy";
import VerseNotes from "./VerseNotes";
import type { Language } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import {
  studyNotebook,
  type PlanInvite,
  type StudyNote,
  type SharedStudyNote,
} from "../lib/study-notebook";
import { requireProAction } from "../lib/membership";
import { friendlyDate } from "../lib/friendly-date";
import copy from "../lib/study-workspace-copy.json";
import proCopy from "../lib/pro-study-preview.json";
import originalCopy from "../lib/original-study-copy.json";
export default function StudyNotebook({
  language,
  onClose,
  onOpenVerse,
  onReadWithFriend,
  initialInvitation,
  shareRoom,
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string) => void;
  onReadWithFriend?: () => void;
  initialInvitation?: string;
  shareRoom?: string;
}) {
  const { userId } = useCommunity();
  return (
    <Notebook
      key={`${userId}:${initialInvitation ?? ""}`}
      language={language}
      onClose={onClose}
      onOpenVerse={onOpenVerse}
      onReadWithFriend={onReadWithFriend}
      initialInvitation={initialInvitation}
      shareRoom={shareRoom}
    />
  );
}
type NotebookNote = StudyNote & {
  shared?: boolean;
  invitation?: string;
  mine?: boolean;
  name?: string;
  plan?: number;
  partnerName?: string;
};
type Kind = "all" | "personal" | "plan" | "devotional" | "shared";
const PAGE = 10;
function Notebook({
  language,
  onClose,
  onOpenVerse,
  onReadWithFriend,
  initialInvitation,
  shareRoom,
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string) => void;
  onReadWithFriend?: () => void;
  initialInvitation?: string;
  shareRoom?: string;
}) {
  const c = copy[language];
  const p = proCopy[language];
  const labels = collaborationCopy(language);
  const [kind, setKind] = useState<Kind>(initialInvitation ? "shared" : "all");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [rows, setRows] = useState<NotebookNote[]>([]);
  const [selected, setSelected] = useState<NotebookNote | null>(null);
  const [busy, setBusy] = useState(true);
  const sequence = useRef(0);
  const nextOffset = useRef(0);
  const [error, setError] = useState(false);
  const [more, setMore] = useState(false);
  // Sharing a note from the notebook: the friends you read a plan with.
  const [shareNote, setShareNote] = useState<NotebookNote | null>(null);
  const shareSequence = useRef(0);
  const [partners, setPartners] = useState<PlanInvite[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState(false);
  const load = useCallback(
    async (offset = 0) => {
      const ticket = ++sequence.current;
      setBusy(true);
      setError(false);
      try {
        const [next, invites] = await Promise.all([
          studyNotebook<NotebookNote[]>(
            kind === "shared"
              ? initialInvitation
                ? "shared"
                : "shared_all"
              : "notes",
            {
              ...(kind === "shared" || kind === "all" ? {} : { kind }),
              ...(kind === "shared" && initialInvitation
                ? { invitation: initialInvitation }
                : {}),
              search: query,
              offset,
            },
          ),
          kind === "shared"
            ? studyNotebook<PlanInvite[]>("invitations").catch(() => [])
            : Promise.resolve([]),
        ]);
        if (ticket === sequence.current) {
          const page = next.slice(0, PAGE).map((n) =>
            kind === "shared"
              ? {
                  ...n,
                  shared: true,
                  invitation: n.invitation ?? initialInvitation,
                  partnerName: invites.find(
                    (invite) =>
                      invite.id === (n.invitation ?? initialInvitation),
                  )?.name,
                }
              : n,
          );
          setRows((old) => (offset === 0 ? page : [...old, ...page]));
          nextOffset.current = offset + PAGE;
          setMore(next.length > PAGE && offset < 5000);
        }
      } catch {
        if (ticket === sequence.current) setError(true);
      } finally {
        if (ticket === sequence.current) setBusy(false);
      }
    },
    [query, kind, sequence, initialInvitation],
  );
  useEffect(() => {
    let live = true;
    void Promise.resolve().then(() => {
      if (live) return load();
    });
    return () => {
      live = false;
    };
  }, [load]);
  const submitSearch = () => {
    const next = search.trim();
    if (next === query) void load();
    else {
      setBusy(true);
      setQuery(next);
    }
  };
  const choose = (note: NotebookNote | null) => {
    ++shareSequence.current;
    setShareNote(null);
    setSelected(note);
    setPartners(null);
    setShareError(false);
  };
  useEffect(
    () => () => {
      ++shareSequence.current;
    },
    [],
  );
  const openShare = (note: NotebookNote) =>
    void requireProAction(async () => {
      const ticket = ++shareSequence.current;
      setShareNote(note);
      setPartners(null);
      setSharing(true);
      setShareError(false);
      try {
        const invites = await studyNotebook<PlanInvite[]>("invitations");
        if (ticket === shareSequence.current)
          setPartners(
            eligibleNotePartners(note, invites).filter(
              (invite) => !shareRoom || invite.id === shareRoom,
            ),
          );
      } catch {
        if (ticket === shareSequence.current) setShareError(true);
      } finally {
        if (ticket === shareSequence.current) setSharing(false);
      }
    });
  const share = async (note: NotebookNote, invite: PlanInvite) => {
    const ticket = ++shareSequence.current;
    setSharing(true);
    setShareError(false);
    try {
      await studyNotebook("share", {
        invitation: invite.id,
        verse: note.verse,
        kind: note.kind ?? "personal",
        context: note.context_id ?? "",
      });
      // Open the shared copy's private comments, not the original note editor.
      const copies = await studyNotebook<SharedStudyNote[]>("shared", {
        invitation: invite.id,
      });
      const shared = copies.find(
        (row) =>
          row.mine &&
          row.verse === note.verse &&
          (row.kind ?? "personal") === (note.kind ?? "personal") &&
          (row.context_id ?? "") === (note.context_id ?? ""),
      );
      if (!shared) throw Error("shared_note_unavailable");
      if (ticket === shareSequence.current) {
        setShareNote(null);
        setPartners(null);
        setSelected({
          ...shared,
          shared: true,
          invitation: invite.id,
          partnerName: invite.name,
        });
      }
    } catch {
      if (ticket === shareSequence.current) setShareError(true);
    } finally {
      if (ticket === shareSequence.current) setSharing(false);
    }
  };
  const context = (note: NotebookNote) =>
    note.kind === "plan" && note.context_id
      ? p.planTitles[Number(note.context_id)]
      : note.kind === "devotional"
        ? p.daily
        : "";
  const kinds: [Kind, string][] = [
    ["all", originalCopy[language].all],
    ["personal", labels.personal],
    ["devotional", labels.devotional],
    ["plan", labels.plan],
    ["shared", labels.shared],
  ];
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardLift>
        <View style={s.shade}>
          <View style={s.sheet}>
            <StudyHeader
              title={shareNote ? c.shareWithFriend : c.myNotes}
              closeLabel={p.close}
              onClose={onClose}
            />
            <SheetScroll
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              {shareNote ? (
                <>
                  <Button
                    secondary
                    icon="chevron-back"
                    title={c.back}
                    onPress={() => choose(null)}
                  />
                  <Text style={s.reference}>{shareNote.reference}</Text>
                  <Text style={s.text} numberOfLines={4}>
                    {shareNote.body}
                  </Text>
                  <Body small>{c.shareChoose}</Body>
                  {sharing && <ActivityIndicator color={colors.goldInk} />}
                  {partners?.map((invite) => (
                    <Pressable
                      key={invite.id}
                      accessibilityRole="button"
                      disabled={sharing}
                      onPress={() => void share(shareNote, invite)}
                      style={s.partner}
                    >
                      <Ionicons
                        name="person-outline"
                        size={20}
                        color={colors.goldInk}
                      />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={s.partnerName}>
                          {invite.group
                            ? `${c.readingGroup} · ${invite.name}`
                            : invite.name}
                        </Text>
                        <Text style={s.small}>{p.planTitles[invite.plan]}</Text>
                      </View>
                      <Text style={s.gold}>{c.share}</Text>
                    </Pressable>
                  ))}
                  {partners?.length === 0 && (
                    <>
                      <Body small>{c.shareNoPartners}</Body>
                      {onReadWithFriend && (
                        <Button
                          secondary
                          title={c.readingTogether}
                          onPress={onReadWithFriend}
                        />
                      )}
                    </>
                  )}
                  {shareError && (
                    <>
                      <Body small>{c.loadError}</Body>
                      <Button
                        secondary
                        title={c.tryAgain}
                        onPress={() => openShare(shareNote)}
                      />
                    </>
                  )}
                </>
              ) : selected ? (
                <>
                  <Button
                    secondary
                    title={c.back}
                    onPress={() => choose(null)}
                  />
                  {selected.shared && selected.invitation ? (
                    <>
                      <SharedNoteThread
                        key={`${selected.invitation}:${selected.id}`}
                        initiallyExpanded
                        detail={
                          selected.mine && selected.partnerName
                            ? `${selected.reference} · ${c.sharedWith.replace("{name}", selected.partnerName)}`
                            : selected.reference
                        }
                        note={
                          selected as import("../lib/study-notebook").SharedStudyNote
                        }
                        invitation={selected.invitation}
                        language={language}
                        onPublic={onClose}
                      />
                    </>
                  ) : (
                    <>
                      <Body>{selected.reference}</Body>
                      <VerseNotes
                        verse={selected.verse}
                        reference={selected.reference}
                        language={language}
                        kind={selected.kind}
                        contextId={selected.context_id}
                        onSaved={() => void load()}
                      />
                      <Button
                        secondary
                        icon="share-outline"
                        title={c.shareWithFriend}
                        onPress={() => openShare(selected)}
                      />
                    </>
                  )}
                  <Button
                    secondary
                    title={p.readPassage}
                    onPress={() => onOpenVerse(selected.verse)}
                  />
                </>
              ) : (
                <>
                  <View style={s.searchBox}>
                    <Ionicons
                      name="search-outline"
                      size={19}
                      color={colors.muted}
                    />
                    <TextInput
                      accessibilityLabel={c.searchNotes}
                      placeholder={c.searchNotes}
                      placeholderTextColor={colors.muted}
                      value={search}
                      onChangeText={setSearch}
                      onSubmitEditing={submitSearch}
                      returnKeyType="search"
                      style={s.input}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={c.search}
                      onPress={submitSearch}
                      style={s.searchAction}
                    >
                      <Ionicons
                        name="arrow-forward"
                        size={19}
                        color={colors.goldInk}
                      />
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={s.chips}
                  >
                    {kinds.map(([value, label]) => (
                      <Pressable
                        key={value}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: kind === value }}
                        onPress={() => {
                          if (value === kind) return;
                          setKind(value);
                          choose(null);
                          setRows([]);
                          setBusy(true);
                        }}
                        style={[s.chip, kind === value && s.chipOn]}
                      >
                        <Text
                          style={[s.chipText, kind === value && s.chipTextOn]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {rows.map((note) => (
                    <NoteBox
                      key={`${note.shared ? "shared" : "own"}:${note.id ?? `${note.kind}:${note.context_id}:${note.verse}`}`}
                      style={s.noteBox}
                    >
                      <Pressable
                        accessibilityRole="button"
                        style={s.note}
                        onPress={() => choose(note)}
                      >
                        <Text style={s.reference} numberOfLines={2}>
                          {note.reference}
                          {context(note) ? ` · ${context(note)}` : ""}
                        </Text>
                        <Text style={s.text} numberOfLines={3}>
                          {note.body}
                        </Text>
                      </Pressable>
                      <View style={s.noteFooter}>
                        <Text style={[s.small, { flex: 1 }]} numberOfLines={1}>
                          {[
                            note.updated_at
                              ? friendlyDate(note.updated_at, language, c)
                              : "",
                            note.shared
                              ? note.mine && note.partnerName
                                ? c.sharedWith.replace(
                                    "{name}",
                                    note.partnerName,
                                  )
                                : note.name
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                        {note.shared ? (
                          <Ionicons
                            name="chatbubbles-outline"
                            size={18}
                            color={colors.muted}
                          />
                        ) : (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`${c.shareWithFriend}: ${note.reference}`}
                            onPress={() => openShare(note)}
                            style={s.shareIcon}
                          >
                            <Ionicons
                              name="share-outline"
                              size={20}
                              color={colors.goldInk}
                            />
                          </Pressable>
                        )}
                      </View>
                    </NoteBox>
                  ))}
                  {!busy && !error && !rows.length && (
                    <Body>{c.emptyNotes}</Body>
                  )}
                  {more && !busy && (
                    <Button
                      secondary
                      title={originalCopy[language].more}
                      onPress={() => void load(nextOffset.current)}
                    />
                  )}
                </>
              )}
              {busy && <ActivityIndicator color={colors.goldInk} />}
              {error && (
                <>
                  <Body>{c.loadError}</Body>
                  <Button
                    secondary
                    title={c.tryAgain}
                    onPress={() => void load()}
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
  noteBox: { paddingBottom: 6, gap: 6 },
  noteFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  shareIcon: {
    width: 44,
    height: 44,
    marginRight: -10,
    justifyContent: "center",
    alignItems: "center",
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 14,
    backgroundColor: colors.white,
    borderRadius: 14,
  },
  searchAction: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 14,
    color: colors.ink,
    fontSize: 16,
  },
  chips: { gap: 8, paddingVertical: 2 },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.green, borderColor: colors.green },
  chipText: { color: colors.ink, fontSize: 14 },
  chipTextOn: { color: colors.paper, fontWeight: "600" },
  note: { gap: 8 },
  reference: { flex: 1, color: colors.goldInk, fontSize: 15 },
  small: { color: colors.muted, fontSize: 13 },
  text: { color: colors.ink, fontSize: 17, lineHeight: 25 },
  gold: { color: colors.goldInk, fontSize: 15 },
  partners: { gap: 10 },
  partner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  partnerName: { color: colors.ink, fontSize: 16 },
});
