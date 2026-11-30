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
import { collaborationCopy } from "../lib/study-collaboration-copy";
import VerseNotes from "./VerseNotes";
import type { Language } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import {
  studyNotebook,
  type PlanInvite,
  type StudyNote,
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
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string) => void;
  onReadWithFriend?: () => void;
}) {
  const { userId } = useCommunity();
  return (
    <Notebook
      key={userId}
      language={language}
      onClose={onClose}
      onOpenVerse={onOpenVerse}
      onReadWithFriend={onReadWithFriend}
    />
  );
}
type NotebookNote = StudyNote & {
  shared?: boolean;
  invitation?: string;
  mine?: boolean;
  name?: string;
  plan?: number;
};
type Kind = "all" | "personal" | "plan" | "devotional" | "shared";
const PAGE = 10;
function Notebook({
  language,
  onClose,
  onOpenVerse,
  onReadWithFriend,
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string) => void;
  onReadWithFriend?: () => void;
}) {
  const c = copy[language];
  const p = proCopy[language];
  const labels = collaborationCopy(language);
  const [kind, setKind] = useState<Kind>("all");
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
  const [partners, setPartners] = useState<PlanInvite[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const [sharedWith, setSharedWith] = useState("");
  const [shareError, setShareError] = useState(false);
  const load = useCallback(
    async (offset = 0) => {
      const ticket = ++sequence.current;
      setBusy(true);
      setError(false);
      try {
        const next = await studyNotebook<NotebookNote[]>(
          kind === "shared" ? "shared_all" : "notes",
          {
            ...(kind === "shared" || kind === "all" ? {} : { kind }),
            search: query,
            offset,
          },
        );
        if (ticket === sequence.current) {
          const page = next
            .slice(0, PAGE)
            .map((n) => (kind === "shared" ? { ...n, shared: true } : n));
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
    [query, kind, sequence],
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
    setSelected(note);
    setPartners(null);
    setSharedWith("");
    setShareError(false);
  };
  const openShare = (note: NotebookNote) =>
    void requireProAction(async () => {
      setSharing(true);
      setShareError(false);
      try {
        const invites = await studyNotebook<PlanInvite[]>("invitations");
        // A plan note can only go to the friend reading that plan.
        setPartners(eligibleNotePartners(note, invites));
      } catch {
        setShareError(true);
      } finally {
        setSharing(false);
      }
    });
  const share = async (note: NotebookNote, invite: PlanInvite) => {
    setSharing(true);
    setShareError(false);
    try {
      await studyNotebook("share", {
        invitation: invite.id,
        verse: note.verse,
        kind: note.kind ?? "personal",
        context: note.context_id ?? "",
      });
      setPartners(null);
      setSharedWith(invite.name);
    } catch {
      setShareError(true);
    } finally {
      setSharing(false);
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
              title={c.myNotes}
              closeLabel={p.close}
              onClose={onClose}
            />
            <SheetScroll
              contentContainerStyle={s.content}
              keyboardShouldPersistTaps="handled"
            >
              {selected ? (
                <>
                  <Button
                    secondary
                    title={c.back}
                    onPress={() => choose(null)}
                  />
                  <Body>{selected.reference}</Body>
                  {selected.shared && selected.invitation ? (
                    <>
                      <Body small>{selected.name}</Body>
                      <Body>{selected.body}</Body>
                      <SharedNoteThread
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
                      <VerseNotes
                        verse={selected.verse}
                        reference={selected.reference}
                        language={language}
                        kind={selected.kind}
                        contextId={selected.context_id}
                        onSaved={() => void load()}
                      />
                      {!!sharedWith && (
                        <Text style={s.gold}>
                          {c.sharedWith.replace("{name}", sharedWith)}
                        </Text>
                      )}
                      {partners === null ? (
                        <Button
                          secondary
                          icon="people-outline"
                          title={c.shareWithFriend}
                          loading={sharing}
                          disabled={sharing}
                          onPress={() => openShare(selected)}
                        />
                      ) : partners.length ? (
                        <View style={s.partners}>
                          <Body small>{c.shareChoose}</Body>
                          {partners.map((invite) => (
                            <Pressable
                              key={invite.id}
                              accessibilityRole="button"
                              disabled={sharing}
                              onPress={() => void share(selected, invite)}
                              style={({ pressed }) => [
                                s.partner,
                                pressed && { opacity: 0.7 },
                              ]}
                            >
                              <Ionicons
                                name="person-outline"
                                size={20}
                                color={colors.goldInk}
                              />
                              <View style={{ flex: 1, gap: 2 }}>
                                <Text style={s.partnerName}>{invite.name}</Text>
                                <Text style={s.small}>
                                  {p.planTitles[invite.plan]}
                                </Text>
                              </View>
                              <Text style={s.gold}>{c.share}</Text>
                            </Pressable>
                          ))}
                        </View>
                      ) : (
                        <View style={s.partners}>
                          <Body small>{c.shareNoPartners}</Body>
                          {onReadWithFriend && (
                            <Button
                              secondary
                              title={c.readingTogether}
                              onPress={onReadWithFriend}
                            />
                          )}
                        </View>
                      )}
                      {shareError && <Body small>{c.loadError}</Body>}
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
                    <View
                      key={`${note.shared ? "shared" : "own"}:${note.id ?? `${note.kind}:${note.context_id}:${note.verse}`}`}
                      style={s.noteRow}
                    >
                      <Pressable
                        accessibilityRole="button"
                        style={[s.note, { flex: 1 }]}
                        onPress={() => choose(note)}
                      >
                        <View style={s.noteTop}>
                          <Text style={s.reference} numberOfLines={2}>
                            {note.reference}
                            {context(note) ? ` · ${context(note)}` : ""}
                            {note.shared
                              ? ` · ${labels.shared} · ${note.name}`
                              : ""}
                          </Text>
                          {!!note.updated_at && (
                            <Text style={s.small}>
                              {friendlyDate(note.updated_at, language, c)}
                            </Text>
                          )}
                        </View>
                        <Text style={s.text} numberOfLines={3}>
                          {note.body}
                        </Text>
                      </Pressable>
                      {!note.shared && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${c.shareWithFriend}: ${note.reference}`}
                          onPress={() => {
                            choose(note);
                            openShare(note);
                          }}
                          style={s.shareIcon}
                        >
                          <Ionicons
                            name="share-outline"
                            size={21}
                            color={colors.goldInk}
                          />
                        </Pressable>
                      )}
                    </View>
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
  noteRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  shareIcon: {
    width: 44,
    height: 44,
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
  note: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.line,
    gap: 8,
  },
  noteTop: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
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
