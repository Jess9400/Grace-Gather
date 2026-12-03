import { noteFirstEntry } from "../lib/first-entry-offer";
import { membershipStatus, onUpgrade, proBillingUIEnabled, showUpgrade, subscribeMembershipAccount, upgradeForError, upgradeSnapshot, type Membership } from "../lib/membership";
import { journalEntryBlocked } from "../lib/journal-allowance";
import { submitJournalEntry } from "../lib/journal-entry-submit";
import allowanceCopy from "../lib/journal-allowance-copy.json";
import membershipCopy from "../lib/membership-copy.json";
import { unclearWriting, UNCLEAR_REPLY } from "../generated/unclear-writing";
import { useCallback, useRef, useState } from "react";
import { AppState, View, Text, TextInput, StyleSheet, Platform, Pressable, useWindowDimensions } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Screen, Button, Body, Notice, colors, letter, serif } from "./quiet-ui";
import Recorder from "./QuietRecorder";
import { useApp } from "../lib/state";
import { useQuiet } from "../lib/quiet-state";
import { copy, needsSupport, Entry, type Profile } from "../lib/content";
import { resolveJournalResponse } from "../lib/journal-response";
import { q } from "../lib/quiet-copy";
import { quietMood } from "../generated/quiet-diary";
import { suggestJourney } from "../lib/ai";
import { isSignedIn } from "../lib/account";
import { transcribeRecording } from "../lib/ai-audio";
import { aiCopy, AI_CONSENT_VERSION } from "../lib/ai-copy";
import { journalCopy } from "../lib/journal-library-copy";
import { backend } from "../lib/backend";
import JournalAIPermissionDialog from "./JournalAIPermissionDialog";
import SafetyFooter from "./SafetyFooter";
import { track } from "../lib/analytics";
// One line of writing on the letter, and the room it offers before it grows.
const LINE = 35;
const MIN_LINES = 7;
// Rules sit below each full line box, not at the font baseline. Keeping the
// same line height and scroll offset as the editor avoids crossing letters.
function RuledLines({ height, offset, lineHeight }: { height: number; offset: number; lineHeight: number }) {
  const shift = offset % lineHeight;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      {Array.from({ length: Math.ceil(height / lineHeight) + 1 }, (_, index) => (
        <View key={index} style={[s.paperLine, { top: (index + 1) * lineHeight - shift - 1 }]} />
      ))}
    </View>
  );
}
export default function Diary() {
  const { profile, saveEntry, entries } = useApp(),
    { draft, update, clear } = useQuiet();
  // A new page saved once but not yet finished (for example when storage
  // failed partway) keeps its id, so trying again cannot make a duplicate.
  const saving = useRef<string | undefined>(undefined);
  const askedForGuidance = useRef(false);
  const submitLock = useRef(false);
  const [member, setMember] = useState<Membership | null>(null);
  const [accessChecking, setAccessChecking] = useState(false);
  const [accessFailed, setAccessFailed] = useState(false);
  const [accessAttempt, setAccessAttempt] = useState(0);
  const [busy, setBusy] = useState(false),
    // While someone is typing, the page gives the letter the whole screen
    // above the keyboard.
    [writing, setWriting] = useState(false),
    [recording, setRecording] = useState(false),
    [error, setError] = useState(""),
    [permissionOpen, setPermissionOpen] = useState(false),
    [permissionIntent, setPermissionIntent] = useState<"submit" | "transcribe">("submit");
  const { fontScale } = useWindowDimensions();
  const [paperHeight, setPaperHeight] = useState(0);
  // The letter glows softly while it has the caret (no hard focus box).
  const [focused, setFocused] = useState(false);
  // Outside the iPhone editor the letter grows line by line with the writing.
  const [contentHeight, setContentHeight] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [areaHeight, setAreaHeight] = useState(0);
  // Leave room for three writing lines before showing the date and salutation.
  const showLetterHeading = !writing || !paperHeight || paperHeight >= 100 + 105 * fontScale;
  const iphone = Platform.OS === "ios";
  const lineHeight = LINE * fontScale;
  const inputHeight = Math.max(
    MIN_LINES * lineHeight,
    Math.ceil(contentHeight / lineHeight) * lineHeight,
  );
  useFocusEffect(useCallback(() => () => {
    if (iphone) setWriting(false);
  }, [iphone]));
  const useAI = profile.journalAIConsentVersion === AI_CONSENT_VERSION;
  const lang = profile.language;
  // Opened from a reading (e.g. Advent): its question is the letter's prompt.
  // What the person writes stays entirely their own.
  const { question } = useLocalSearchParams<{ question?: string }>();
  const prompt =
    typeof question === "string" && question.trim() && question.length <= 200
      ? question.trim()
      : copy(lang, "prompt");
  // Editing a saved prayer, opened from its Edit button.
  const editing = entries.find((e) => e.id === draft.entryId && !e.deletedAt);
  const checkAccess = !!backend && proBillingUIEnabled() && useAI && !editing;
  const entryBlocked = checkAccess && journalEntryBlocked(member);
  useFocusEffect(useCallback(() => {
    if (!checkAccess) return;
    void accessAttempt; // Explicit Retry reruns this focus subscription.
    let active = true, sequence = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh(offer = false) {
      const ticket = ++sequence;
      clearTimeout(timer);
      setAccessChecking(true);
      setAccessFailed(false);
      try {
        const next = await membershipStatus();
        if (!active || ticket !== sequence) return;
        setMember(next);
        if (offer && journalEntryBlocked(next)) showUpgrade("journal_entry_limit");
        const untilReset = Date.parse(next.resetsAt) - Date.now();
        if (Number.isFinite(untilReset)) timer = setTimeout(() => void refresh(), Math.min(86400000, Math.max(1000, untilReset + 1000)));
      } catch { if (active && ticket === sequence) setAccessFailed(true); }
      finally { if (active && ticket === sequence) setAccessChecking(false); }
    }
    void refresh(true);
    const foreground = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    const account = subscribeMembershipAccount(() => { setMember(null); void refresh(); });
    const upgrade = onUpgrade(() => { if (!upgradeSnapshot()) void refresh(); });
    return () => { active = false; sequence++; clearTimeout(timer); foreground.remove(); account?.unsubscribe(); upgrade(); };
  }, [checkAccess, accessAttempt]));
  const composerBlocked = checkAccess && (entryBlocked || accessChecking || accessFailed || !member);
  function transcribe() {
    if (!draft.audio) return;
    setBusy(true);
    setError("");
    void transcribeRecording(draft.audio, lang)
      .then((text) => update({ text: [draft.text, text].filter(Boolean).join("\n\n").slice(0, 30000) }))
      .catch(() => setError(aiCopy(lang, "requestFailed")))
      .finally(() => setBusy(false));
  }
  async function submit(settings: Profile = profile) {
    if (submitLock.current) return;
    if (
      !draft.text.trim() &&
      !draft.audio &&
      !Object.keys(draft.chosen).length
    ) {
      setError(copy(lang, "needEntry"));
      return;
    }
    submitLock.current = true;
    setBusy(true);
    setError("");
    const mood = quietMood(draft.text, draft.chosen, lang),
      safety = needsSupport(draft.text),
      // Writing that can't be understood yet (keyboard mashing, a test word)
      // gets Psalm 62:8 and a gentle invitation, with no AI call and without
      // using one of the day's replies. Chosen feelings always count as meaning.
      unclear =
        !safety &&
        !Object.keys(draft.chosen).length &&
        unclearWriting(draft.text);
    const id = draft.entryId ?? saving.current ?? randomUUID();
    const previous = entries.find((e) => e.id === id);
    // An edit that changes the words keeps the earlier wording, so nothing a
    // person wrote to God can disappear without them choosing to delete it.
    const changed = !!previous && previous.text !== draft.text;
    let entry: Entry = {
      ...previous,
      response: undefined,
      // Reclassify the edited writing. A failed request must not reuse the
      // previous entry's theme, action or fallback verse IDs.
      themeId: undefined,
      suggestedAction: undefined,
      suggestedActionExplanation: undefined,
      suggestedReflection: undefined,
      passageIds: undefined,
      actionIds: undefined,
      aiUnavailable: undefined,
      id,
      createdAt: draft.createdAt,
      text: draft.text,
      audio: draft.audio,
      conversation: previous?.conversation,
      reflection: previous?.reflection,
      revisions: changed
        ? [
            {
              text: previous.text,
              savedAt: previous.editedAt ?? previous.createdAt,
            },
            ...(previous.revisions ?? []),
          ].slice(0, 10)
        : previous?.revisions,
      editedAt: changed ? new Date().toISOString() : previous?.editedAt,
      mood: unclear ? "unsure" : mood,
      ...(unclear
        ? { themeId: "unclear", suggestedReflection: UNCLEAR_REPLY[lang] }
        : {}),
      guidance: Object.keys(draft.chosen).length ? "selected" : "local",
      feelings: { ...draft.chosen },
      safety,
      prefs: {
        language: settings.language,
        scriptureLanguage: settings.scriptureLanguage,
        tradition: settings.tradition,
        edition: settings.edition,
      },
    };
    try {
      const guided = settings.journalAIConsentVersion === AI_CONSENT_VERSION && !!draft.text.trim() && !safety && !unclear;
      if (guided && proBillingUIEnabled()) {
        const latest = await membershipStatus();
        setMember(latest);
        if (!editing && journalEntryBlocked(latest)) throw Error("journal_entry_limit");
      }
      saving.current = entry.id;
      entry = await submitJournalEntry(entry, settings, entries, {
        request: guided ? async () => {
          // Without an account the server cannot reply; the entry page
          // offers to add an email and then writes the reply.
          if (!(await isSignedIn())) throw Error("signed_out");
          return suggestJourney(draft.text, settings, entry.id);
        } : undefined,
        resolve: resolveJournalResponse,
        save: saveEntry,
      });
      // Only that an entry was saved, never what it says. "first" marks the
      // person's first entry, the moment they first receive a verse.
      const first = !entries.some((e) => e.id !== entry.id && !e.deletedAt);
      track("journal_entry_saved", { ai: entry.guidance === "ai", voice: !!entry.audio, edited: changed, first });
      if (first) await noteFirstEntry(entry).catch(() => {});
      router.push({ pathname: "/entry/[id]", params: { id: entry.id } });
      // The saved page is finished. Whoever comes back here, by Back or by
      // "Talk to God", finds a fresh page; editing goes through Edit.
      saving.current = undefined;
      clear();
    } catch (error) {
      if (upgradeForError(error)) {
        setMember(current => current ? { ...current, entries: 0 } : current);
        return;
      }
      setError(journalCopy(lang, "cloudSaveFailed"));
    } finally {
      setBusy(false);
      submitLock.current = false;
    }
  }
  return (
    <Screen
      back
      home
      place="pews"
      compact={writing}
      onCompactBack={iphone ? () => setWriting(false) : undefined}
      // "I'm done writing" never needs a scroll to find: it rests at the
      // bottom of the screen, and on the keyboard while typing.
      footer={
        <View style={s.footer}>
          <Button
            title={entryBlocked ? membershipCopy[lang][member?.plan === "pro" ? "membership" : "continue"] :
              busy
                ? aiCopy(lang, "working")
                : q(lang, editing ? "saveChanges" : "done")
            }
            onPress={() => {
              if (entryBlocked) { showUpgrade("journal_entry_limit"); return; }
              if (!useAI && backend && draft.text.trim() && !needsSupport(draft.text) && !askedForGuidance.current) {
                askedForGuidance.current = true;
                setPermissionIntent("submit");
                setPermissionOpen(true);
              } else void submit();
            }}
            disabled={busy || recording || (composerBlocked && !entryBlocked)}
            loading={busy}
          />
        </View>
      }
    >
      <JournalAIPermissionDialog
        visible={permissionOpen}
        onClose={() => setPermissionOpen(false)}
        onAllowed={(next) => { setPermissionOpen(false); if (permissionIntent === "transcribe") transcribe(); else void submit(next); }}
        onWithout={permissionIntent === "submit" ? () => { setPermissionOpen(false); void submit({ ...profile, journalAIConsentVersion: undefined }); } : undefined}
      />
      {!writing && (
        <Text accessibilityRole="header" style={s.title}>
          {q(lang, editing ? "editingTitle" : "land")}
        </Text>
      )}
      {!writing && editing && (
        <Text style={s.editing}>
          {q(lang, "editingFrom").replace(
            "{date}",
            new Date(editing.createdAt).toLocaleString(lang, {
              weekday: "long",
              month: "long",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            }),
          )}
        </Text>
      )}
      {composerBlocked && <View style={{ gap: 12 }}>
        {entryBlocked && member ? <>
          <Body>{allowanceCopy[lang].entryReset.replace("{date}", new Date(member.resetsAt).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" }))}</Body>
          <Body small>{member.plan === "free" ? allowanceCopy[lang].entryUpgrade : allowanceCopy[lang].entryIntro}</Body>
          <Button secondary title={allowanceCopy[lang].done} onPress={() => router.navigate("/history")} />
        </> : <Body>{accessFailed ? membershipCopy[lang].statusUnavailable : aiCopy(lang, "working")}</Body>}
        {accessFailed && <Button secondary title={membershipCopy[lang].retry} onPress={() => setAccessAttempt(n => n + 1)} />}
      </View>}
      {!composerBlocked && Platform.OS !== "web" && !writing && (
        <View style={{ gap: 10 }}>
          <Text
            accessibilityRole="header"
            style={{ color: colors.ink, fontSize: 16 }}
          >
            {q(lang, "audioJournal")}
          </Text>
          <Recorder
            language={lang}
            value={draft.audio}
            onChange={(audio) => update({ audio })}
            onBusyChange={setRecording}
          />
          {draft.audio && (
            <Button
              secondary
              title={aiCopy(lang, "transcribe")}
              disabled={busy || recording}
              onPress={() => {
                if (useAI) transcribe();
                else { setPermissionIntent("transcribe"); setPermissionOpen(true); }
              }}
            />
          )}
        </View>
      )}
      {!composerBlocked && <View
        style={[s.paper, writing && s.paperWriting, focused && s.paperFocused]}
        onLayout={writing ? (event) => setPaperHeight(event.nativeEvent.layout.height) : undefined}
      >
        <View style={s.rule} />
        {showLetterHeading && (
          <>
            <Text style={s.date}>
              {new Date(draft.createdAt).toLocaleDateString(lang, {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            </Text>
            <Text style={s.dear}>{q(lang, "dear")}</Text>
          </>
        )}
        <View
          style={writing && s.writingArea}
          onLayout={(event) => setAreaHeight(event.nativeEvent.layout.height)}
        >
          <RuledLines height={areaHeight} offset={iphone && writing ? scrollTop : 0} lineHeight={lineHeight} />
          {iphone && !writing ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy(lang, "entryLabel")}
              disabled={busy || recording}
              onPress={() => setWriting(true)}
              style={{ minHeight: 280 }}
            >
              <Text numberOfLines={8} allowFontScaling={false} style={[s.preview, { lineHeight, fontSize: 21 * fontScale }, !draft.text && { color: letter.muted }]}>
                {draft.text || prompt}
              </Text>
            </Pressable>
          ) : (
            <TextInput
              accessibilityLabel={copy(lang, "entryLabel")}
              multiline
              // The iPhone editor scrolls inside the letter so the caret stays
              // above the keyboard (#229, #233). Elsewhere the letter grows
              // and the page scrolls, like adding lines to real paper.
              scrollEnabled={iphone}
              onScroll={iphone ? (event) => setScrollTop(event.nativeEvent.contentOffset.y) : undefined}
              allowFontScaling={false}
              onContentSizeChange={
                iphone ? undefined : (event) => setContentHeight(event.nativeEvent.contentSize.height)
              }
              autoFocus={iphone}
              editable={!busy}
              maxLength={30000}
              value={draft.text}
              onChangeText={(text) => update({ text })}
              placeholder={prompt}
              placeholderTextColor={letter.muted}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              style={[
                s.input,
                { lineHeight, fontSize: 21 * fontScale, minHeight: MIN_LINES * lineHeight },
                iphone ? writing && s.iphoneInput : { height: inputHeight },
                Platform.OS === "web" && s.noOutline,
              ]}
            />
          )}
        </View>
      </View>}
      <Notice text={error} />
      {editing && !writing && (
        <Button
          secondary
          title={q(lang, "cancelEdit")}
          disabled={busy}
          onPress={() => {
            clear();
            // Editing opened the writing tab, so Back would land on Home:
            // return to the prayer that was being edited.
            router.navigate({
              pathname: "/entry/[id]",
              params: { id: editing.id },
            });
          }}
        />
      )}
      {!writing && <SafetyFooter />}
    </Screen>
  );
}
const s = StyleSheet.create({
  title: { fontFamily: serif, fontSize: 35, lineHeight: 43, color: colors.ink },
  editing: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  // The letter stays a cream page with dark ink in the candlelit room.
  paper: {
    backgroundColor: letter.paper,
    borderRadius: 16,
    padding: 25,
    paddingLeft: 37,
    position: "relative",
    borderWidth: 1,
    borderColor: "#C9A45C40",
    marginTop: 8,
    boxShadow: "0px 14px 34px rgba(0,0,0,.35)",
  },
  rule: {
    position: "absolute",
    left: 24,
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "#B28A3E40",
  },
  date: { color: letter.muted, fontSize: 12, marginBottom: 20 },
  dear: {
    fontFamily: serif,
    fontSize: 26,
    fontStyle: "italic",
    color: letter.ink,
    marginBottom: 16,
  },
  preview: { color: letter.ink, fontFamily: serif, fontSize: 21, lineHeight: LINE },
  paperLine: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "#B28A3E30" },
  iphoneInput: { flex: 1, minHeight: 0, paddingBottom: 10 },
  input: {
    color: letter.ink,
    fontFamily: serif,
    fontSize: 21,
    lineHeight: LINE,
    textAlignVertical: "top",
    includeFontPadding: false,
    padding: 0,
    backgroundColor: "transparent",
  },
  // On iPhone, while typing, the letter fills the space between the top of
  // the screen and "I'm done writing", however tall the keyboard leaves it.
  // A longer entry scrolls inside the letter, so the line being typed stays
  // in view.
  paperWriting: { flex: 1, minHeight: 0, marginTop: 0, paddingVertical: 12 },
  paperFocused: {
    borderColor: "#C9A45C8C",
    boxShadow: "0px 0px 0px 4px rgba(201,164,92,.12), 0px 18px 40px rgba(0,0,0,.45)",
  },
  writingArea: { flex: 1, minHeight: 0 },
  noOutline: { outlineStyle: "none" } as object,
  footer: {
    paddingHorizontal: 22,
    paddingTop: 10,
    paddingBottom: 12,
    width: "100%",
    maxWidth: 620,
    alignSelf: "center",
  },
});
