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
  ActivityIndicator,
  StyleSheet,
  type ScrollViewInstance,
} from "react-native";
import { Body, colors, LetterSurface, letter, serif } from "./quiet-ui";
import VerseNotes from "./VerseNotes";
import type { Language } from "../lib/content";
import { useCommunity } from "../lib/discussion-state";
import {
  studyNotebook,
  type PlanInvite,
  type StudyNote,
} from "../lib/study-notebook";
import { requireProAction } from "../lib/membership";
import { notebookHTML, noteTimestamp } from "../lib/notebook-export";
import { printJournal } from "../lib/journal-files";
import FormattedNote from "./FormattedNote";
import { useReducedMotion } from "../lib/use-reduced-motion";
import notebookCopy from "../lib/notebook-copy.json";
import copy from "../lib/study-workspace-copy.json";
import proCopy from "../lib/pro-study-preview.json";
import markCopy from "../lib/study-marks-copy.json";
import SavedPassages from "./SavedPassages";

export default function StudyNotebook({
  language,
  onClose,
  onOpenVerse,
  onReadWithFriend,
  onShared,
  shareRoom,
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string, openNote?: boolean) => void;
  onReadWithFriend?: () => void;
  onShared: (invitation: string) => void;
  shareRoom?: string;
}) {
  const { userId } = useCommunity();
  return (
    <Notebook
      key={userId}
      language={language}
      onClose={onClose}
      onOpenVerse={onOpenVerse}
      onReadWithFriend={onReadWithFriend}
      onShared={onShared}
      shareRoom={shareRoom}
    />
  );
}
type NotebookNote = StudyNote;
const PAGE = 10;
function Notebook({
  language,
  onClose,
  onOpenVerse,
  onReadWithFriend,
  onShared,
  shareRoom,
}: {
  language: Language;
  onClose: () => void;
  onOpenVerse: (verse: string, openNote?: boolean) => void;
  onReadWithFriend?: () => void;
  onShared: (invitation: string) => void;
  shareRoom?: string;
}) {
  const c = copy[language];
  const p = proCopy[language];
  const nc = notebookCopy[language];
  const mc = markCopy[language];
  const [tab, setTab] = useState<"notes" | "saved" | "highlight">("notes");
  const [offset, setOffset] = useState(0);
  const [exportHTML, setExportHTML] = useState("");
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [rows, setRows] = useState<NotebookNote[]>([]);
  const [selected, setSelected] = useState<NotebookNote | null>(null);
  const [busy, setBusy] = useState(true);
  const sequence = useRef(0);
  const scroll = useRef<ScrollViewInstance>(null);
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
        const next = await studyNotebook<NotebookNote[]>("notes_page", {
          search: query,
          offset,
        });
        if (ticket === sequence.current) {
          const page = next.slice(0, PAGE);
          setRows(page);
          setOffset(offset);
          setMore(next.length > PAGE);
          scroll.current?.scrollTo({ y: 0, animated: false });
        }
      } catch {
        if (ticket === sequence.current) setError(true);
      } finally {
        if (ticket === sequence.current) setBusy(false);
      }
    },
    [query, sequence],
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
      if (ticket === shareSequence.current) onShared(invite.id);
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
  async function prepareExport() {
    setExportBusy(true);
    setExportError(false);
    setExportHTML("");
    try {
      const notes: StudyNote[] = [];
      let cursor: string | undefined, snapshot: string | undefined;
      do {
        const page = await studyNotebook<{
          rows: StudyNote[];
          snapshot: string;
        }>("export_notes", { cursor, snapshot });
        notes.push(...page.rows);
        snapshot = page.snapshot;
        if (page.rows.length < 50) break;
        const next = page.rows[page.rows.length - 1].id;
        if (!next || next === cursor) throw Error("invalid_cursor");
        cursor = next;
      } while (true);
      setExportHTML(
        notebookHTML(
          notes.sort(
            (a, b) =>
              b.updated_at.localeCompare(a.updated_at) ||
              (a.id ?? "").localeCompare(b.id ?? ""),
          ),
          language,
        ),
      );
    } catch {
      setExportError(true);
    } finally {
      setExportBusy(false);
    }
  }
  const reduced = useReducedMotion();
  return (
    <Modal
      visible
      transparent
      animationType={reduced ? "none" : "slide"}
      onRequestClose={onClose}
    >
      <KeyboardLift>
        <View style={s.shade}>
          <View style={s.sheet}>
            <StudyHeader
              title={shareNote ? c.shareWithFriend : c.myNotes}
              closeLabel={p.close}
              onClose={onClose}
            />
            <SheetScroll
              ref={scroll}
              style={{ flex: 1 }}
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
                            ? invite.name
                              ? `${c.readingGroup} · ${invite.name}`
                              : c.readingGroup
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
                  <VerseNotes
                    verse={selected.verse}
                    reference={selected.reference}
                    language={language}
                    kind={selected.kind}
                    contextId={selected.context_id}
                    onSaved={() => void load(offset)}
                  />
                  <Button
                    secondary
                    icon="share-outline"
                    title={c.shareWithFriend}
                    onPress={() => openShare(selected)}
                  />
                  <Button
                    secondary
                    title={p.readPassage}
                    onPress={() => onOpenVerse(selected.verse)}
                  />
                </>
              ) : (
                <>
                  <Text style={s.lede}>{nc.gathered}</Text>
                  <View style={s.searchBox}>
                    <Ionicons
                      name="search-outline"
                      size={19}
                      color={colors.muted}
                    />
                    <TextInput
                      accessibilityLabel={
                        tab === "notes" ? c.searchNotes : mc.search
                      }
                      placeholder={tab === "notes" ? c.searchNotes : mc.search}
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
                  <View accessibilityRole="tablist" style={s.tabs}>
                    {(["notes", "saved", "highlight"] as const).map((value) => (
                      <Pressable
                        key={value}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: value === tab }}
                        onPress={() => setTab(value)}
                        style={[s.tab, value === tab && s.activeTab]}
                      >
                        <Text
                          style={[s.tabText, value === tab && s.activeTabText]}
                        >
                          {value === "notes"
                            ? mc.notes
                            : value === "saved"
                              ? mc.saved
                              : mc.highlights}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <View style={s.chips}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ expanded: privacyOpen }}
                      onPress={() => setPrivacyOpen(!privacyOpen)}
                      style={s.chip}
                    >
                      <Ionicons
                        name="lock-closed-outline"
                        size={15}
                        color={colors.goldInk}
                      />
                      <Text style={s.chipText}>{nc.private}</Text>
                    </Pressable>
                    {tab === "notes" && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ disabled: exportBusy }}
                        disabled={exportBusy}
                        onPress={() => void prepareExport()}
                        style={s.chip}
                      >
                        {exportBusy ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.goldInk}
                          />
                        ) : (
                          <Ionicons
                            name="download-outline"
                            size={16}
                            color={colors.goldInk}
                          />
                        )}
                        <Text style={s.chipText}>{nc.export}</Text>
                      </Pressable>
                    )}
                  </View>
                  {privacyOpen && <Body small>{c.privateNotice}</Body>}
                  {tab !== "notes" ? (
                    <SavedPassages
                      key={`${tab}:${query}`}
                      kind={tab}
                      query={query}
                      language={language}
                      onOpenVerse={(id) => onOpenVerse(id, false)}
                    />
                  ) : (
                    <>
                      {!!exportHTML && (
                        <View style={{ gap: 8 }}>
                          <Body small>{nc.exportReady}</Body>
                          <Button
                            secondary
                            title={nc.savePDF}
                            onPress={() => {
                              void printJournal(exportHTML).catch(() =>
                                setExportError(true),
                              );
                            }}
                          />
                        </View>
                      )}
                      {exportError && <Body small>{nc.exportError}</Body>}
                      {!!rows.length && (
                        <Text style={s.pagesLabel}>{nc.pages}</Text>
                      )}
                      {rows.map((note) => (
                        <LetterSurface
                          key={
                            note.id ??
                            `${note.kind}:${note.context_id}:${note.verse}`
                          }
                        >
                          <View style={s.page}>
                            <Pressable
                              accessibilityRole="button"
                              style={s.note}
                              onPress={() => choose(note)}
                            >
                              <View style={s.refLine}>
                                <Text
                                  style={s.paperReference}
                                  numberOfLines={2}
                                >
                                  {note.reference}
                                </Text>
                                {note.kind !== "personal" && note.kind && (
                                  <Text style={s.tag} numberOfLines={1}>
                                    {note.kind === "devotional"
                                      ? nc.devotional
                                      : `${nc.plan} · ${context(note)}`}
                                  </Text>
                                )}
                              </View>
                              <FormattedNote
                                style={s.paperText}
                                numberOfLines={3}
                                body={note.body}
                                formatting={note.formatting}
                              />
                            </Pressable>
                            <View style={s.noteFooter}>
                              <Text style={s.paperDate}>
                                {noteTimestamp(note.updated_at, language)}
                              </Text>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${c.shareWithFriend}: ${note.reference}`}
                                onPress={() => openShare(note)}
                                style={s.shareIcon}
                              >
                                <Ionicons
                                  name="share-outline"
                                  size={19}
                                  color={letter.gold}
                                />
                              </Pressable>
                            </View>
                          </View>
                        </LetterSurface>
                      ))}
                      {!busy && !error && !rows.length && (
                        <View style={s.empty}>
                          <Ionicons
                            name="book-outline"
                            size={26}
                            color={colors.gold}
                          />
                          <Body>{c.emptyNotes}</Body>
                        </View>
                      )}
                      {(offset > 0 || more) && (
                        <View style={s.exportRow}>
                          <Button
                            secondary
                            title={nc.previous}
                            disabled={busy || offset === 0}
                            onPress={() =>
                              void load(Math.max(0, offset - PAGE))
                            }
                          />
                          <Text style={s.small}>
                            {nc.page} {Math.floor(offset / PAGE) + 1}
                          </Text>
                          <Button
                            secondary
                            title={nc.next}
                            disabled={busy || !more}
                            onPress={() => void load(offset + PAGE)}
                          />
                        </View>
                      )}
                    </>
                  )}
                </>
              )}
              {tab === "notes" && busy && (
                <ActivityIndicator color={colors.goldInk} />
              )}
              {tab === "notes" && error && (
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
  tabs: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 16,
    borderBottomWidth: 1,
    borderColor: colors.line,
  },
  tab: {
    minHeight: 44,
    justifyContent: "center",
    borderBottomWidth: 2,
    borderColor: "transparent",
    paddingHorizontal: 2,
  },
  activeTab: { borderColor: colors.gold },
  tabText: { color: colors.muted, fontSize: 14 },
  activeTabText: { color: colors.ink, fontWeight: "600" },
  shade: {
    flex: 1,
    backgroundColor: "#0009",
    justifyContent: "flex-end",
    alignItems: "center",
  },
  sheet: {
    backgroundColor: colors.paper,
    width: "100%",
    maxWidth: 720,
    height: "88%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 22,
    gap: 8,
  },
  content: { paddingTop: 4, paddingBottom: 28, gap: 14 },
  lede: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    paddingLeft: 16,
    paddingRight: 4,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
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
    paddingVertical: 12,
    color: colors.ink,
    fontSize: 15,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipText: { color: colors.ink, fontSize: 13 },
  pagesLabel: {
    color: colors.goldInk,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    paddingTop: 6,
  },
  // Each note is the reader's own writing, so it stays a cream page.
  page: {
    backgroundColor: letter.paper,
    borderRadius: 18,
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 4,
    gap: 4,
  },
  note: { gap: 8 },
  refLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 6,
  },
  paperReference: {
    color: letter.gold,
    fontSize: 15,
    fontWeight: "600",
    flexShrink: 1,
  },
  tag: {
    maxWidth: "100%",
    color: letter.muted,
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: letter.line,
    overflow: "hidden",
  },
  paperText: {
    color: letter.ink,
    fontFamily: serif,
    fontSize: 18,
    lineHeight: 27,
  },
  noteFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderColor: letter.line,
    marginTop: 8,
  },
  paperDate: { color: letter.muted, fontSize: 12, lineHeight: 17 },
  shareIcon: {
    width: 44,
    height: 44,
    marginRight: -12,
    justifyContent: "center",
    alignItems: "center",
  },
  empty: {
    alignItems: "center",
    gap: 10,
    padding: 28,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.line,
  },
  exportRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  reference: { flex: 1, color: colors.goldInk, fontSize: 15 },
  small: { color: colors.muted, fontSize: 13 },
  text: { color: colors.ink, fontSize: 17, lineHeight: 25 },
  gold: { color: colors.goldInk, fontSize: 15 },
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
