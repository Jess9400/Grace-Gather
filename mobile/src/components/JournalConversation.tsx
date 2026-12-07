import {
  membershipStatus,
  proBillingUIEnabled,
  showUpgrade,
  upgradeForError,
  isMembershipLimit,
} from "../lib/membership";
import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ActivityIndicator,
  TextInput,
  Pressable,
  StyleSheet,
  Image,
  Platform,
  ScrollView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentRef, ReactNode } from "react";
import { router } from "expo-router";
import { randomUUID } from "expo-crypto";
import { Screen, Notice, colors } from "./quiet-ui";
import { TextAction } from "./CommunityControls";
import { useApp } from "../lib/state";
import { backend } from "../lib/backend";
import { continueJournal } from "../lib/ai";
import { AI_CONSENT_VERSION } from "../lib/ai-copy";
import { copy, needsSupport, type Entry, type Profile } from "../lib/content";
import { chatCopy } from "../lib/journal-chat-copy";
import {
  jc,
  journalActionCopy,
  type JournalCopyKey,
} from "../lib/journal-copy";
import { shouldSendJournalKey } from "../lib/journal-composer";
import {
  JOURNAL_MESSAGE_LIMIT,
  partitionJournalMessages,
} from "../lib/journal-chat";
import { journalCopy } from "../lib/journal-library-copy";
import { useSignedIn } from "../lib/account";
import JournalActionButton from "./JournalActionButton";
import JournalAIPermissionDialog from "./JournalAIPermissionDialog";
import SafetyFooter from "./SafetyFooter";
import { useJournalAllowance } from "../lib/use-journal-allowance";
import { journalAllowance } from "../lib/journal-allowance";
import JournalResetNotice from "./JournalResetNotice";
import allowanceCopy from "../lib/journal-allowance-copy.json";
import membershipCopy from "../lib/membership-copy.json";
export default function JournalConversation({
  entry,
  initialAction,
  onAction,
  children,
}: {
  children: ReactNode;
  entry: Entry;
  initialAction: string;
  onAction: (id: string) => void;
}) {
  const { profile, appendJournalMessages } = useApp();
  const [allowanceRevision, setAllowanceRevision] = useState(0);
  const [details, setDetails] = useState(false),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [focused, setFocused] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);
  const [permissionOpen, setPermissionOpen] = useState(false);
  const [chatting, setChatting] = useState(false);
  const [checkingAllowance, setCheckingAllowance] = useState(false);
  const [open, setOpen] = useState(false);
  const [olderOpen, setOlderOpen] = useState(false);
  const [scrollKey, setScrollKey] = useState<string>();
  const lock = useRef(false);
  const composerRef = useRef<ComponentRef<typeof TextInput>>(null);
  useEffect(() => {
    if (!chatting) return;
    const frame = requestAnimationFrame(() => composerRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [chatting]);
  const lang = profile.language,
    messages = entry.conversation ?? [];
  const pending = messages.at(-1)?.role === "user";
  const enabled = profile.journalAIConsentVersion === AI_CONSENT_VERSION;
  // Replies need an account; say so before someone types, not after.
  const signedIn = useSignedIn();
  const member = useJournalAllowance(
    signedIn,
    `${entry.id}:${messages.length}:${allowanceRevision}`,
  );
  const allowance = journalAllowance(member, lang);
  const resumeCopy = allowanceCopy[lang];
  const needsEmail = !!backend && enabled && signedIn === false;
  const full = messages.length >= JOURNAL_MESSAGE_LIMIT;
  const { older, recent } = partitionJournalMessages(messages);
  async function continueChat() {
    if (checkingAllowance) return;
    setCheckingAllowance(true);
    try {
      // This check spends no reply. The server still validates the allowance
      // when sending, and remains authoritative if the status cannot load.
      if (backend && signedIn && proBillingUIEnabled()) {
        const member = await membershipStatus();
        if (
          !pending &&
          member.enforced &&
          !member.admin &&
          member.followups <= 0
        ) {
          showUpgrade("journal_followup_limit");
          return;
        }
      }
      setChatting(true);
      setOpen(true);
      setScrollKey(randomUUID());
    } catch {
      setChatting(true);
      setOpen(true);
      setScrollKey(randomUUID());
    } finally {
      setCheckingAllowance(false);
    }
  }
  const renderMessage = (m: (typeof messages)[number]) => (
    <View key={m.id} style={m.role === "user" ? s.user : s.assistant}>
      <Text style={s.meta}>
        {chatCopy(lang, m.role === "user" ? "you" : "ai")}
      </Text>
      <Text selectable style={s.message}>
        {m.support ? copy(lang, "supportDesc") : m.content}
      </Text>
      {pending && m.id === messages.at(-1)?.id && (
        <View style={s.pendingReply}>
          {!busy && allowance?.followups === 0 && member ? (
            <JournalResetNotice language={lang} resetsAt={member.resetsAt} offerUpgrade={member.plan === "free"} />
          ) : (
            <Text accessibilityLiveRegion="polite" style={s.meta}>
              {busy
                ? chatCopy(lang, "waiting")
                : error || chatCopy(lang, "failed")}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={chatCopy(lang, "retry")}
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={() => void send()}
            style={s.retryReply}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.goldInk} />
            ) : (
              <Ionicons name="refresh" size={20} color={colors.goldInk} />
            )}
            <Text style={s.retryLabel}>{chatCopy(lang, "retry")}</Text>
          </Pressable>
        </View>
      )}
      {m.role === "assistant" && m.actionId && !m.support && (
        <>
          <Text style={s.message}>
            {m.actionExplanation ??
              journalActionCopy(lang, "", m.actionId).invitation}
          </Text>
          <JournalActionButton
            title={jc(lang, m.actionId as JournalCopyKey)}
            onPress={() => onAction(m.actionId!)}
          />
        </>
      )}
    </View>
  );
  async function send(settings: Profile = profile) {
    if (lock.current || (!pending && (full || !text.trim()))) return;
    const hasPermission =
      settings.journalAIConsentVersion === AI_CONSENT_VERSION;
    if (!!backend && hasPermission && signedIn === false) {
      router.push("/sign-in");
      return;
    }
    if (!backend) {
      setError(chatCopy(lang, "local"));
      return;
    }
    // A locally detected urgent safety message should receive the existing
    // support response without asking the person to enable an AI provider.
    const urgent = needsSupport(
      pending ? (messages.at(-1)?.content ?? "") : text,
    );
    if (!hasPermission && !urgent) {
      setPermissionOpen(true);
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    setNeedsSignIn(false);
    let saved = entry;
    try {
      if (!pending) {
        saved = await appendJournalMessages(entry.id, [
          { id: randomUUID(), role: "user", content: text.trim() },
        ]);
        setText("");
      }
    } catch {
      setError(chatCopy(lang, "saveFailed"));
      setBusy(false);
      lock.current = false;
      return;
    }
    setOpen(true);
    setScrollKey(saved.conversation?.at(-1)?.id);
    try {
      const history = saved.conversation ?? [];
      const result = needsSupport(history.at(-1)!.content)
        ? { content: "", support: true }
        : await continueJournal(saved, settings, history, [
            ...new Set([
              initialAction,
              ...history.flatMap((m) => (m.actionId ? [m.actionId] : [])),
            ]),
          ]);
      await appendJournalMessages(entry.id, [
        {
          id: `reply-${history.at(-1)!.id}`,
          role: "assistant",
          ...result,
          content: result.support ? copy(lang, "supportDesc") : result.content,
        },
      ]);
      setChatting(false);
      setFocused(false);
      setScrollKey(`reply-${history.at(-1)!.id}`);
    } catch (error) {
      if (isMembershipLimit(error)) {
        setChatting(false);
        if (error.message === "journal_followup_limit") {
          // Keep the limit visible with the saved, retryable message even if
          // membership status is still loading or the person closes checkout.
          setError(membershipCopy[lang].followupLimit);
        }
        if (proBillingUIEnabled()) upgradeForError(error);
        return;
      }
      setNeedsSignIn(
        error instanceof Error && error.message.startsWith("Sign in"),
      );
      setError(
        chatCopy(
          lang,
          error instanceof Error && error.message === "rate_limited"
            ? "rateLimit"
            : error instanceof Error && error.message === "provider_busy"
              ? "providerBusy"
              : "failed",
        ),
      );
    } finally {
      setBusy(false);
      lock.current = false;
      setAllowanceRevision((n) => n + 1);
    }
  }
  const unavailable = full;
  const composer = entry.safety ? undefined : (
    <View style={s.dock}>
      {details && <Text style={s.meta}>{chatCopy(lang, "privacy")}</Text>}
      <View style={s.chatFrame}>
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[s.cloudCorner, s.cloudLeft]}
        >
          <Image
            source={require("../../assets/journal/cloud-books-compact.png")}
            style={[s.cloudArt, { left: 0 }]}
            resizeMode="contain"
            accessible={false}
          />
        </View>
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[s.cloudCorner, s.cloudRight]}
        >
          <Image
            source={require("../../assets/journal/cloud-books-compact.png")}
            style={[s.cloudArt, { right: 0 }]}
            resizeMode="contain"
            accessible={false}
          />
        </View>
        <View style={[s.composer, focused && s.composerFocused]}>
          <TextInput
            ref={composerRef}
            accessibilityLabel={chatCopy(lang, "label")}
            placeholder={chatCopy(lang, "intro")}
            placeholderTextColor={colors.muted}
            multiline
            returnKeyType="send"
            submitBehavior={Platform.OS === "web" ? "newline" : "submit"}
            onSubmitEditing={
              Platform.OS === "web" ? undefined : () => void send()
            }
            onKeyPress={(event) => {
              if (
                Platform.OS === "web" &&
                shouldSendJournalKey(event.nativeEvent)
              ) {
                event.preventDefault();
                void send();
              }
            }}
            maxLength={1500}
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            editable={!busy && !pending && !full}
            style={s.input}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={chatCopy(lang, "send")}
            accessibilityState={{
              disabled: unavailable || busy || (!pending && !text.trim()),
            }}
            disabled={unavailable || busy || (!pending && !text.trim())}
            onPress={() => void send()}
            style={[
              s.send,
              (unavailable || busy || (!pending && !text.trim())) && {
                opacity: 0.4,
              },
            ]}
          >
            <Ionicons name="arrow-up" size={23} color={colors.paper} />
          </Pressable>
        </View>
      </View>
      <View style={s.metaRow}>
        <Text style={[s.meta, { flex: 1 }]}>
          {busy
            ? chatCopy(lang, "waiting")
            : error
              ? ""
              : !backend
                ? chatCopy(lang, "local")
                : needsEmail
                  ? chatCopy(lang, "emailFirst")
                  : full
                    ? chatCopy(lang, "limit")
                    : !enabled
                      ? chatCopy(lang, "consent")
                      : ""}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={chatCopy(lang, "privacy")}
          accessibilityState={{ expanded: details }}
          onPress={() => setDetails(!details)}
          style={s.info}
        >
          <Ionicons
            name="information-circle-outline"
            size={18}
            color={colors.muted}
          />
        </Pressable>
      </View>
      <Notice text={error} />
      {needsEmail && (
        <TextAction
          title={chatCopy(lang, "addEmail")}
          onPress={() => router.push("/sign-in")}
        />
      )}
      {needsSignIn && (
        <TextAction
          title={chatCopy(lang, "signin")}
          onPress={() => {
            router.push("/sign-in");
          }}
        />
      )}
    </View>
  );
  return (
    <Screen back home keyboard scrollToEndKey={scrollKey}>
      <JournalAIPermissionDialog
        visible={permissionOpen}
        onClose={() => setPermissionOpen(false)}
        onAllowed={(next) => {
          setPermissionOpen(false);
          void send(next);
        }}
      />
      {children}
      {messages.length > 0 && (
        <View style={s.conversation}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={journalCopy(lang, "conversation")}
            onPress={() => setOpen(!open)}
            style={s.disclosure}
          >
            <Text style={s.disclosureTitle}>
              {journalCopy(lang, "conversation")}
            </Text>
            <Text style={s.meta}>{messages.length}</Text>
            <Ionicons
              name={open ? "chevron-up" : "chevron-down"}
              size={18}
              color={colors.muted}
            />
          </Pressable>
          {open && (
            <View style={s.thread}>
              {older.length > 0 && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: olderOpen }}
                    onPress={() => setOlderOpen(!olderOpen)}
                    style={s.olderControl}
                  >
                    <Text style={s.meta}>
                      {journalCopy(lang, "earlier")} · {older.length}
                    </Text>
                    <Ionicons
                      name={olderOpen ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={colors.muted}
                    />
                  </Pressable>
                  {olderOpen && (
                    <ScrollView
                      nestedScrollEnabled
                      style={{ maxHeight: 360 }}
                      contentContainerStyle={{ gap: 20 }}
                      keyboardShouldPersistTaps="handled"
                    >
                      {older.map(renderMessage)}
                    </ScrollView>
                  )}
                </>
              )}
              {recent.map(renderMessage)}
            </View>
          )}
        </View>
      )}
      {/* The reply box is part of the page, so the whole page scrolls and
          the suggested step is never hidden behind it. */}
      {!entry.safety && !chatting && (
        <View style={s.feedback}>
          <View
            pointerEvents="none"
            accessible={false}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={s.feedbackOrnament}
          >
            <View style={s.feedbackRule} />
            <View style={s.feedbackArtCrop}>
              <Image
                source={require("../../assets/journal/cloud-books-compact.png")}
                style={s.feedbackArt}
                resizeMode="contain"
                accessible={false}
              />
            </View>
            <View style={s.feedbackRule} />
          </View>
          <Text accessibilityRole="header" style={s.feedbackTitle}>
            {chatCopy(lang, "helped").toLocaleUpperCase(lang)}
          </Text>
          {allowance && <Text style={s.allowance}>{allowance.summary}</Text>}
          {allowance?.followups === 0 && member && (
            <JournalResetNotice language={lang} resetsAt={member.resetsAt} offerUpgrade={member.plan === "free"} />
          )}
          <View style={s.feedbackChoices}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: checkingAllowance }}
              disabled={checkingAllowance}
              onPress={() => router.navigate("/(tabs)")}
              style={({ pressed }) => [
                s.feedbackChoice,
                pressed && s.feedbackPressed,
                checkingAllowance && s.feedbackDisabled,
              ]}
            >
              <Text style={s.feedbackChoiceText}>
                {chatCopy(lang, "homeAfter")}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                disabled: checkingAllowance,
                busy: checkingAllowance,
              }}
              disabled={checkingAllowance}
              onPress={() => void continueChat()}
              style={({ pressed }) => [
                s.feedbackChoice,
                pressed && s.feedbackPressed,
                checkingAllowance && s.feedbackDisabled,
              ]}
            >
              {checkingAllowance && (
                <ActivityIndicator size="small" color={colors.goldInk} />
              )}
              <Text style={s.feedbackChoiceText}>
                {messages.length > 0
                  ? resumeCopy.resume
                  : chatCopy(lang, "continueAfter")}
              </Text>
            </Pressable>
          </View>
        </View>
      )}
      {chatting && !pending && composer}
      {!focused && <SafetyFooter />}
    </Screen>
  );
}

const s = StyleSheet.create({
  pendingReply: {
    marginTop: 12,
    gap: 6,
    borderTopWidth: 1,
    borderColor: colors.line,
    paddingTop: 10,
  },
  retryReply: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 44,
  },
  retryLabel: { color: colors.goldInk, fontSize: 13, fontWeight: "500" },
  allowance: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    maxWidth: "100%",
  },
  feedback: {
    alignItems: "center",
    gap: 10,
    paddingTop: 24,
    paddingBottom: 16,
  },
  feedbackOrnament: { flexDirection: "row", alignItems: "center", gap: 14 },
  feedbackRule: { width: 40, height: 1, backgroundColor: colors.line },
  feedbackArtCrop: { width: 84, height: 44, overflow: "hidden" },
  feedbackArt: {
    position: "absolute",
    width: 300,
    height: 150,
    left: 0,
    top: -55,
  },
  feedbackTitle: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: 1.2,
    textAlign: "center",
  },
  feedbackChoices: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
    width: "100%",
    maxWidth: 440,
  },
  feedbackChoice: {
    flexGrow: 1,
    flexBasis: 170,
    maxWidth: 220,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: colors.white,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  feedbackChoiceText: {
    flexShrink: 1,
    textAlign: "center",
    color: colors.ink,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "500",
  },
  feedbackPressed: { opacity: 0.7 },
  feedbackDisabled: { opacity: 0.45 },
  conversation: { marginTop: 8 },
  disclosure: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: colors.line,
  },
  disclosureTitle: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
    fontWeight: "500",
  },
  olderControl: {
    minHeight: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dock: { marginTop: 8, gap: 4 },
  // The cloud art sits wholly inside the reply box area.
  chatFrame: {
    paddingTop: 46,
    paddingBottom: 6,
  },
  cloudCorner: {
    position: "absolute",
    top: 0,
    width: 140,
    height: 72,
    overflow: "hidden",
  },
  cloudLeft: { left: -4 },
  cloudRight: { right: -4 },
  cloudArt: {
    position: "absolute",
    top: -86,
    width: 460,
    height: 230,
  },
  composerFocused: { borderColor: colors.gold },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 12,
    padding: 10,
    paddingLeft: 14,
    minHeight: 64,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 24,
    backgroundColor: colors.white,
  },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 24,
    minHeight: 44,
    maxHeight: 120,
    padding: 8,
    color: colors.ink,
    textAlignVertical: "top",
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.ink,
  },
  metaRow: { flexDirection: "row", alignItems: "center", paddingLeft: 8 },
  meta: { fontSize: 12, lineHeight: 18, color: colors.muted },
  info: {
    minWidth: 44,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  thread: { gap: 20, paddingTop: 8, paddingBottom: 20 },
  user: {
    alignSelf: "flex-end",
    maxWidth: "88%",
    padding: 16,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    backgroundColor: colors.white,
    gap: 6,
  },
  assistant: { alignSelf: "stretch", gap: 8, paddingVertical: 8 },
  message: { fontSize: 16, lineHeight: 26, color: colors.ink },
});
