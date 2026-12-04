import { Ionicons } from "@expo/vector-icons";
import { requireProAction } from "../lib/membership";
import { StudyAction as Button } from "./StudyControls";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  ActivityIndicator,
  Switch,
  TextInput,
  useWindowDimensions,
  View,
  StyleSheet,
  Text,
  Pressable,
  Platform,
} from "react-native";
import { Body, LetterSurface, letter, serif, switchColors } from "./quiet-ui";
import { useCommunity } from "../lib/discussion-state";
import type { Language } from "../lib/content";
import { studyNotebook, type StudyNote } from "../lib/study-notebook";
import FormattedNote from "./FormattedNote";
import {
  cleanMarks,
  hasNoteStyle,
  editMarks,
  toggleMark,
  trimNote,
  type NoteMark,
  type NoteStyle,
} from "../lib/note-format";
import { noteTimestamp } from "../lib/notebook-export";
import notebookCopy from "../lib/notebook-copy.json";
import copy from "../lib/study-workspace-copy.json";
const closeNotes = {
  en: "Close notes",
  pt: "Fechar notas",
  es: "Cerrar notas",
  ru: "Закрыть заметки",
};
/** Who reads a note, shown in place of the lock, with a switch to change it. */
export type NoteAudience = {
  label: string;
  on: boolean;
  busy?: boolean;
  onChange: (on: boolean) => void;
};
export default function VerseNotes(props: {
  verse: string;
  reference: string;
  language: Language;
  kind?: "personal" | "plan" | "devotional";
  contextId?: string;
  onSaved?: () => void;
  collapsed?: boolean;
  hidden?: boolean;
  onClose?: () => void;
  placeholder?: string;
  /** Raise this number to open the editor and put the cursor in the note. */
  focusKey?: number;
  audience?: NoteAudience;
}) {
  const { userId } = useCommunity();
  return (
    <NoteEditor
      key={`${userId}:${props.kind}:${props.contextId}:${props.verse}`}
      {...props}
    />
  );
}
function NoteEditor({
  verse,
  reference,
  language,
  onSaved,
  kind = "personal",
  contextId = "",
  collapsed = false,
  hidden = false,
  onClose,
  placeholder,
  focusKey = 0,
  audience,
}: {
  verse: string;
  reference: string;
  language: Language;
  kind?: "personal" | "plan" | "devotional";
  contextId?: string;
  onSaved?: () => void;
  collapsed?: boolean;
  hidden?: boolean;
  onClose?: () => void;
  placeholder?: string;
  focusKey?: number;
  audience?: NoteAudience;
}) {
  const c = copy[language],
    n = notebookCopy[language];
  const [formatting, setFormatting] = useState<NoteMark[]>([]);
  const [savedFormatting, setSavedFormatting] = useState("[]");
  const [preview, setPreview] = useState(false);
  const [timestamp, setTimestamp] = useState("");
  const [createdAt, setCreatedAt] = useState("");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  // While someone types on a phone, the field holds one height and long text
  // scrolls inside it. A field that grew with every line pushed Save down
  // behind the keyboard; a steady one keeps the whole note page, Save
  // included, where the keyboard opening left it.
  const [typing, setTyping] = useState(false);
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const typingHeight =
    Platform.OS !== "web" || windowWidth < 700
      ? Math.round(Math.min(200, Math.max(120, windowHeight * 0.2)))
      : undefined;
  // Deleting takes two taps: the bin opens the Delete button.
  const [removeOpen, setRemoveOpen] = useState(false);
  // How formatting works, shown when a style is tapped with nothing selected.
  const [hint, setHint] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const selectedRange = useRef({ start: 0, end: 0 });
  const [body, setBody] = useState("");
  const [savedBody, setSavedBody] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    studyNotebook<StudyNote | null>("note", { verse, kind, context: contextId })
      .then((note) => {
        if (active) {
          setBody(note?.body ?? "");
          setSavedBody(note?.body ?? "");
          const marks = cleanMarks(note?.body ?? "", note?.formatting);
          setFormatting(marks);
          setSavedFormatting(JSON.stringify(marks));
          setPreview(!!note?.body);
          setTimestamp(note?.updated_at ?? "");
          setCreatedAt(note?.created_at ?? "");
          setReady(true);
        }
      })
      .catch(() => {
        if (active) setError(c.loadError);
      });
    return () => {
      active = false;
    };
  }, [verse, kind, contextId, attempt, c.loadError]);
  // Add a note on the study page: open the editor and put the cursor in it.
  // A focused field is what brings the note into view under a long chapter:
  // the page scrolls a focused field clear of the keyboard, and a browser
  // scrolls to it. A request made before this note was on screen is ignored,
  // so moving to another verse never opens the keyboard by itself.
  const [asked, setAsked] = useState(focusKey);
  if (asked !== focusKey) {
    setAsked(focusKey);
    setPreview(false);
  }
  const focused = useRef(focusKey);
  useEffect(() => {
    if (collapsed || !ready || preview || focused.current === focusKey) return;
    focused.current = focusKey;
    const field = input.current;
    field?.focus();
    if (Platform.OS === "web")
      (field as unknown as Element | null)?.scrollIntoView?.({
        block: "center",
        behavior: "smooth",
      });
  }, [collapsed, focusKey, preview, ready]);
  async function save(remove = false) {
    if (!remove && !(await requireProAction(() => {}))) return;
    if (busy) return;
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      const trimmed = trimNote(body, formatting);
      await studyNotebook(remove ? "delete" : "save", {
        verse,
        kind,
        context: contextId,
        reference,
        body: trimmed.body,
        formatting: trimmed.formatting,
      });
      setSavedBody(remove ? "" : trimmed.body);
      setBody(remove ? "" : trimmed.body);
      setFormatting(remove ? [] : trimmed.formatting);
      setSavedFormatting(JSON.stringify(remove ? [] : trimmed.formatting));
      const now = remove ? "" : new Date().toISOString();
      setTimestamp(now);
      if (!savedBody) setCreatedAt(now);
      setPreview(!remove);
      setRemoveOpen(false);
      setHint(false);
      setSaved(true);
      onSaved?.();
    } catch {
      setError(c.saveError);
    } finally {
      setBusy(false);
    }
  }
  // A saved note shows the style buttons only while words are selected.
  const styles: NoteStyle[] =
    !preview || selection.start !== selection.end
      ? ["bold", "underline", "highlight"]
      : [];
  const applyStyle = (style: NoteStyle) => {
    const range = selectedRange.current;
    const chosen = range.end > range.start;
    // With nothing selected, say how formatting works instead.
    setHint(!chosen);
    if (chosen) {
      setFormatting(
        toggleMark(body, formatting, range.start, range.end, style),
      );
      // Show the styled text immediately; the native editor stays a plain
      // TextInput to preserve stable typing.
      setPreview(true);
      setSaved(false);
    }
  };
  // Keep the editor mounted so closing and reopening does not discard a draft.
  if (hidden || (collapsed && !body && !error)) return null;
  // A note is the reader's own writing, so it sits on the cream letter page.
  return (
    <LetterSurface>
      <View style={s.page}>
        <View style={s.heading}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.reference}>{reference}</Text>
            {!!(createdAt || timestamp) && (
              <Text style={s.caption}>
                {timestamp && timestamp !== createdAt ? n.updated : n.created} ·{" "}
                {noteTimestamp(timestamp || createdAt, language)}
              </Text>
            )}
          </View>
          {!!savedBody && !preview && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={c.remove}
              accessibilityState={{ expanded: removeOpen }}
              onPress={() => setRemoveOpen(!removeOpen)}
              hitSlop={6}
              style={s.privacy}
            >
              <Ionicons name="trash-outline" size={17} color={letter.muted} />
            </Pressable>
          )}
          {!audience && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={n.private}
              accessibilityState={{ expanded: privacyOpen }}
              onPress={() => setPrivacyOpen(!privacyOpen)}
              hitSlop={6}
              style={s.privacy}
            >
              <Ionicons
                name="lock-closed-outline"
                size={17}
                color={letter.muted}
              />
            </Pressable>
          )}
          {onClose && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={closeNotes[language]}
              onPress={onClose}
              hitSlop={6}
              style={s.privacy}
            >
              <Ionicons name="close" size={21} color={letter.ink} />
            </Pressable>
          )}
        </View>
        {audience && (
          <View style={s.audience}>
            <Ionicons
              name={audience.on ? "people-outline" : "lock-closed-outline"}
              size={17}
              color={letter.muted}
            />
            <Text style={[s.caption, s.audienceText]}>{audience.label}</Text>
            <Switch
              accessibilityLabel={audience.label}
              value={audience.on}
              disabled={audience.busy}
              onValueChange={audience.onChange}
              {...switchColors}
            />
          </View>
        )}
        {privacyOpen && (
          <View style={{ gap: 5 }}>
            <Body small>{c.privateNotice}</Body>
            {!!createdAt && timestamp !== createdAt && (
              <Text style={s.caption}>
                {n.created} · {noteTimestamp(createdAt, language)}
              </Text>
            )}
          </View>
        )}
        {removeOpen && !!savedBody && !preview && (
          <Button
            secondary
            icon="trash-outline"
            title={c.remove}
            disabled={busy}
            onPress={() => void save(true)}
          />
        )}
        {!ready && !error && <ActivityIndicator color={letter.gold} />}
        {ready && (
          <>
            {preview ? (
              <FormattedNote
                selectable
                body={body}
                formatting={formatting}
                style={s.preview}
              />
            ) : (
              <>
                <TextInput
                  ref={input}
                  onFocus={() => {
                    setTyping(true);
                    void requireProAction(() => {});
                  }}
                  onBlur={() => setTyping(false)}
                  multiline
                  editable={!busy}
                  textAlignVertical="top"
                  accessibilityLabel={c.notes}
                  placeholder={placeholder ?? c.placeholder}
                  placeholderTextColor={letter.muted}
                  value={body}
                  onSelectionChange={(event) => {
                    const range = event.nativeEvent.selection;
                    // Some platforms report a collapsed range after blur.
                    // Ignore it when a formatting control takes focus.
                    if (range.end > range.start || input.current?.isFocused()) {
                      selectedRange.current = range;
                      setSelection(range);
                    }
                  }}
                  onChangeText={(value) => {
                    setFormatting(editMarks(body, value, formatting));
                    selectedRange.current = { start: 0, end: 0 };
                    setSelection(selectedRange.current);
                    setBody(value);
                    setHint(false);
                    setSaved(false);
                  }}
                  maxLength={20000}
                  style={[
                    s.input,
                    typing && !!typingHeight && { height: typingHeight },
                  ]}
                />
                {hint && <Text style={s.caption}>{n.selectText}</Text>}
              </>
            )}
            <View style={s.toolbar}>
              {preview && (
                <Button
                  secondary
                  title={n.edit}
                  onPress={() => {
                    selectedRange.current = { start: 0, end: 0 };
                    setSelection(selectedRange.current);
                    setPreview(false);
                  }}
                />
              )}
              {styles.map((style) => (
                <Pressable
                  key={style}
                  accessibilityRole="button"
                  accessibilityLabel={n[style]}
                  accessibilityState={{
                    selected: hasNoteStyle(
                      body,
                      formatting,
                      selection.start,
                      selection.end,
                      style,
                    ),
                  }}
                  disabled={busy}
                  onPressIn={(event) => {
                    // A mouse/touch on the toolbar must not discard the
                    // browser's text selection before onPress runs.
                    if (Platform.OS === "web") event.preventDefault();
                  }}
                  onPress={() => applyStyle(style)}
                  style={[
                    s.formatAction,
                    hasNoteStyle(
                      body,
                      formatting,
                      selection.start,
                      selection.end,
                      style,
                    ) && s.formatSelected,
                    selection.start === selection.end && { opacity: 0.4 },
                  ]}
                >
                  <Text
                    style={[
                      s.formatText,
                      style === "bold" && { fontWeight: "700" },
                      style === "underline" && {
                        textDecorationLine: "underline",
                      },
                      style === "highlight" && {
                        backgroundColor: "#D9B974",
                      },
                    ]}
                  >
                    {style === "bold" ? "B" : style === "underline" ? "U" : "H"}
                  </Text>
                </Pressable>
              ))}
              <View style={{ flex: 1 }} />
              {(!preview ||
                body.trim() !== savedBody ||
                JSON.stringify(trimNote(body, formatting).formatting) !==
                  savedFormatting ||
                busy) && (
                <Button
                  title={c.save}
                  disabled={
                    !body.trim() ||
                    (body.trim() === savedBody &&
                      JSON.stringify(trimNote(body, formatting).formatting) ===
                        savedFormatting) ||
                    busy
                  }
                  loading={busy}
                  onPress={() => void save()}
                />
              )}
            </View>
          </>
        )}
        {saved && <Body small>{c.saved}</Body>}
        {!!error && (
          <View>
            <Body small>{error}</Body>
            {!ready && (
              <Button
                secondary
                title={c.tryAgain}
                onPress={() => {
                  setError("");
                  setAttempt((n) => n + 1);
                }}
              />
            )}
          </View>
        )}
      </View>
    </LetterSurface>
  );
}
const s = StyleSheet.create({
  heading: { flexDirection: "row", alignItems: "center", gap: 4 },
  audience: { flexDirection: "row", alignItems: "center", gap: 8 },
  audienceText: { flex: 1 },
  privacy: {
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  reference: {
    color: letter.gold,
    fontSize: 15,
    fontWeight: "600",
    flexShrink: 1,
  },
  caption: { color: letter.muted, fontSize: 13, lineHeight: 20 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: letter.line,
  },
  formatAction: {
    minWidth: 40,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: letter.line,
  },
  formatText: { color: letter.ink, fontSize: 18 },
  formatSelected: { backgroundColor: "#E8D9B8", borderColor: letter.gold },
  preview: {
    minHeight: 84,
    color: letter.ink,
    fontFamily: serif,
    fontSize: 19,
    lineHeight: 28,
    paddingVertical: 6,
  },
  page: {
    gap: 10,
    padding: 18,
    borderRadius: 20,
    backgroundColor: letter.paper,
  },
  input: {
    minHeight: 96,
    maxHeight: 280,
    paddingVertical: 6,
    paddingHorizontal: 2,
    fontFamily: serif,
    fontSize: 19,
    lineHeight: 28,
    color: letter.ink,
  },
});
