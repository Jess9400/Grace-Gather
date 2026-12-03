import { eligibleNotePartners } from "../lib/reading-connections";
import { Ionicons } from "@expo/vector-icons";
import { KeyboardLift, SheetScroll } from "./KeyboardSheet";
import { StudyAction as Button, StudyHeader } from "./StudyControls";
import { Fragment, useCallback, useEffect, useState, useRef } from "react";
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
  const overview = !shareNote && !selected;
  const Surface = overview ? LetterSurface : Fragment;
  return (
    <Modal
      visible
      transparent
      animationType={reduced ? "none" : "fade"}
      onRequestClose={onClose}
    >
      <KeyboardLift>
        <View style={s.shade}>
          <Surface>
            <View style={[s.sheet, overview && s.paperSheet]}>
              {overview && <View pointerEvents="none" style={s.spine} />}
              {overview ? (
                <View style={s.paperHeader}>
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text accessibilityRole="header" style={s.paperTitle}>
                      {c.myNotes}
                    </Text>
                    <Text style={s.paperSubtitle}>{nc.gathered}</Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={p.close}
                    onPress={onClose}
                    style={s.searchAction}
                  >
                    <Ionicons name="close" size={22} color={letter.ink} />
                  </Pressable>
                </View>
              ) : (
                <StudyHeader
                  title={shareNote ? c.shareWithFriend : c.myNotes}
                  closeLabel={p.close}
                  onClose={onClose}
                />
              )}
              <SheetScroll
                ref={scroll}
                contentContainerStyle={[s.content, overview && s.paperContent]}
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
                          <Text style={s.small}>
                            {p.planTitles[invite.plan]}
                          </Text>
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
                    <View style={s.paperTools}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={nc.private}
                        accessibilityState={{ expanded: privacyOpen }}
                        onPress={() => setPrivacyOpen(!privacyOpen)}
                        style={s.privacyAction}
                      >
                        <Ionicons
                          name="lock-closed-outline"
                          size={14}
                          color={letter.muted}
                        />
                        <Text style={s.paperSmall}>{nc.private}</Text>
                      </Pressable>
                      {tab === "notes" && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={nc.export}
                          accessibilityState={{ disabled: exportBusy }}
                          disabled={exportBusy}
                          onPress={() => void prepareExport()}
                          style={s.searchAction}
                        >
                          {exportBusy ? (
                            <ActivityIndicator color={letter.gold} />
                          ) : (
                            <Ionicons
                              name="download-outline"
                              size={21}
                              color={letter.gold}
                            />
                          )}
                        </Pressable>
                      )}
                    </View>
                    {privacyOpen && <Body small>{c.privateNotice}</Body>}
                    <View style={s.searchBox}>
                      <Ionicons
                        name="search-outline"
                        size={19}
                        color={letter.muted}
                      />
                      <TextInput
                        accessibilityLabel={
                          tab === "notes" ? c.searchNotes : mc.search
                        }
                        placeholder={
                          tab === "notes" ? c.searchNotes : mc.search
                        }
                        placeholderTextColor={letter.muted}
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
                      {(["notes", "saved", "highlight"] as const).map(
                        (value) => (
                          <Pressable
                            key={value}
                            accessibilityRole="tab"
                            accessibilityState={{ selected: value === tab }}
                            onPress={() => setTab(value)}
                            style={[s.tab, value === tab && s.activeTab]}
                          >
                            <Text
                              style={[
                                s.tabText,
                                value === tab && s.activeTabText,
                              ]}
                            >
                              {value === "notes"
                                ? mc.notes
                                : value === "saved"
                                  ? mc.saved
                                  : mc.highlights}
                            </Text>
                          </Pressable>
                        ),
                      )}
                    </View>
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
                        <Text style={s.pagesLabel}>{nc.pages}</Text>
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
                        {rows.map((note) => (
                          <View
                            key={
                              note.id ??
                              `${note.kind}:${note.context_id}:${note.verse}`
                            }
                            style={s.noteBox}
                          >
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
                                <Text style={s.paperDate}>
                                  {noteTimestamp(note.updated_at, language)}
                                </Text>
                              </View>
                              {note.kind !== "personal" && note.kind && (
                                <Text style={s.tag}>
                                  {note.kind === "devotional"
                                    ? nc.devotional
                                    : `${nc.plan} · ${context(note)}`}
                                </Text>
                              )}
                              <FormattedNote
                                style={s.paperText}
                                numberOfLines={3}
                                body={note.body}
                                formatting={note.formatting}
                              />
                            </Pressable>
                            <View style={s.noteFooter}>
                              <View style={{ flex: 1 }} />
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${c.shareWithFriend}: ${note.reference}`}
                                onPress={() => openShare(note)}
                                style={s.shareIcon}
                              >
                                <Ionicons
                                  name="share-outline"
                                  size={20}
                                  color={letter.gold}
                                />
                              </Pressable>
                            </View>
                          </View>
                        ))}
                        {!busy && !error && !rows.length && (
                          <Body>{c.emptyNotes}</Body>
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
                            <Text style={s.paperSmall}>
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
          </Surface>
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
    borderColor: letter.line,
  },
  tab: {
    minHeight: 44,
    justifyContent: "center",
    borderBottomWidth: 2,
    borderColor: "transparent",
    paddingHorizontal: 2,
  },
  activeTab: { borderColor: letter.gold },
  tabText: { color: letter.muted, fontSize: 14 },
  activeTabText: { color: letter.ink, fontWeight: "600" },
  paperSheet: {
    backgroundColor: letter.paper,
    borderRadius: 22,
    borderLeftWidth: 5,
    borderLeftColor: "#80664B",
    paddingLeft: 26,
    boxShadow: "0 12px 40px #0004",
  },
  spine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 14,
    width: 1,
    backgroundColor: letter.line,
  },
  paperHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    paddingVertical: 8,
  },
  paperTitle: {
    fontFamily: serif,
    color: letter.ink,
    fontSize: 29,
    lineHeight: 35,
  },
  paperSubtitle: { color: letter.muted, fontSize: 13, lineHeight: 20 },
  paperContent: { gap: 12 },
  paperTools: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  privacyAction: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    minHeight: 44,
    paddingRight: 12,
  },
  paperSmall: { color: letter.muted, fontSize: 12, lineHeight: 18 },
  pagesLabel: {
    color: letter.ink,
    fontSize: 15,
    fontWeight: "600",
    paddingTop: 10,
  },
  refLine: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 6,
  },
  paperReference: {
    color: letter.gold,
    fontSize: 15,
    fontWeight: "600",
    flexShrink: 1,
  },
  paperDate: { color: letter.muted, fontSize: 11, lineHeight: 17 },
  paperText: {
    color: letter.ink,
    fontFamily: serif,
    fontSize: 18,
    lineHeight: 27,
  },
  tag: {
    alignSelf: "flex-start",
    color: letter.muted,
    fontSize: 11,
    lineHeight: 17,
  },
  exportRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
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
  noteBox: {
    paddingTop: 14,
    paddingBottom: 4,
    borderBottomWidth: 1,
    borderColor: letter.line,
    gap: 2,
  },
  noteFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 32,
    marginTop: -6,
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
    paddingLeft: 2,
    borderBottomWidth: 1,
    borderColor: letter.line,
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
    color: letter.ink,
    fontSize: 15,
  },
  note: { gap: 8 },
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
