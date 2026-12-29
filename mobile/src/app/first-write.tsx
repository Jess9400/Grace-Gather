import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Redirect, router } from "expo-router";
import { randomUUID } from "expo-crypto";
import {
  Screen,
  Body,
  Button,
  Card,
  Heading,
  Notice,
  Subheading,
  colors,
  letter,
  serif,
} from "../components/quiet-ui";
import { Disclosure } from "../components/QuietControls";
import BrandMark from "../components/BrandMark";
import HelpLine, { AbuseLine } from "../components/HelpLine";
import { useApp } from "../lib/state";
import { useFirstLanguage } from "../lib/first-language";
import { copy, needsSupport, normalizeProfile, type Entry, type JournalResponse, type Language } from "../lib/content";
import { aiCopy } from "../lib/ai-copy";
import { jc, displayedJournalInvitation } from "../lib/journal-copy";
import { quietMood } from "../generated/quiet-diary";
import { unclearWriting, UNCLEAR_REPLY } from "../generated/unclear-writing";
import { submitJournalEntry } from "../lib/journal-entry-submit";
import { resolveJournalResponse } from "../lib/journal-response";
import { fallbackReply } from "../lib/journal-fallback-reply";
import { journalTheme } from "../lib/journal-guidance";
import { offersOngoingSupport } from "../lib/safety";
import { markDeviceIntroSeen } from "../lib/intro-seen";
import {
  FIRST_WRITE_LIMIT,
  requestFirstReply,
  savePendingFirstEntry,
} from "../lib/first-write";
import { track } from "../lib/analytics";
import { useSignedIn } from "../lib/account";

const words = {
  title: ["Don’t know what to say to God?", "Não sabe o que dizer a Deus?", "¿No sabes qué decirle a Dios?", "Не знаете, что сказать Богу?"],
  sub: [
    "Write how you feel, in your own words. You’ll get a verse and one small thing to do today.",
    "Escreva como você está se sentindo, do seu jeito. Você recebe um versículo e um pequeno passo para hoje.",
    "Escribe cómo te sientes, con tus palabras. Recibirás un versículo y un pequeño paso para hoy.",
    "Напишите своими словами, что чувствуете. Вы получите стих и один маленький шаг на сегодня.",
  ],
  placeholder: ["Today I feel…", "Hoje eu sinto…", "Hoy me siento…", "Сегодня я чувствую…"],
  send: ["Get my verse", "Ver meu versículo", "Ver mi versículo", "Показать мой стих"],
  needWords: ["Write a few words first.", "Escreva algumas palavras primeiro.", "Escribe unas palabras primero.", "Сначала напишите несколько слов."],
  haveAccount: ["I already have an account", "Já tenho uma conta", "Ya tengo una cuenta", "У меня уже есть аккаунт"],
  forYou: ["For you today", "Para você hoje", "Para ti hoy", "Для вас сегодня"],
  save: ["Save this to my journal", "Guardar no meu diário", "Guardar en mi diario", "Сохранить в мой дневник"],
  saveSub: [
    "Make a free account to keep this and write again tomorrow.",
    "Crie uma conta grátis para guardar isto e escrever de novo amanhã.",
    "Crea una cuenta gratis para guardarlo y volver a escribir mañana.",
    "Создайте бесплатный аккаунт, чтобы сохранить это и написать снова завтра.",
  ],
  noAI: [
    "We couldn’t write a personal reply just now, so here’s a verse for what you shared.",
    "Não conseguimos escrever uma resposta pessoal agora, então aqui está um versículo para o que você contou.",
    "No pudimos escribir una respuesta personal ahora, así que aquí tienes un versículo para lo que compartiste.",
    "Сейчас не получилось написать личный ответ, поэтому вот стих к тому, чем вы поделились.",
  ],
} as const;
const index: Record<Language, number> = { en: 0, pt: 1, es: 2, ru: 3 };

type Stage = "write" | "consent" | "working" | "reply";

// A new person's first screen (before any account): write how you feel, agree
// or not to AI right here, and get a verse and one small step. Then "Save this
// to my journal" leads to sign-in; the page joins their journal once they are
// in, and the Pro offer follows. One AI reply only: the server holds each
// phone to it, and anything that fails still gives a verse without AI.
export default function FirstWrite() {
  const { profile } = useApp();
  const lang = useFirstLanguage(profile);
  const w = (key: keyof typeof words) => words[key][index[lang]];
  // Before onboarding: the phone's language and its default Bible.
  const settings = normalizeProfile({ ...profile, language: lang, scriptureLanguage: lang });
  const [text, setText] = useState("");
  const [stage, setStage] = useState<Stage>("write");
  const [error, setError] = useState("");
  const [entry, setEntry] = useState<Entry | null>(null);
  const [response, setResponse] = useState<JournalResponse | null>(null);
  const [consented, setConsented] = useState(false);
  const lock = useRef(false);
  // Signed in (back from "Save this to my journal"): on to onboarding, where
  // the page joins their journal.
  const signedIn = useSignedIn();

  function next() {
    if (!text.trim()) return setError(w("needWords"));
    setError("");
    // Someone in danger, or writing that can't be understood yet, never goes
    // to the AI: the reply comes from the phone straight away.
    if (needsSupport(text) || unclearWriting(text)) void finish(false);
    else setStage("consent");
  }

  async function finish(useAI: boolean) {
    if (lock.current) return;
    lock.current = true;
    setStage("working");
    setConsented(useAI);
    const safety = needsSupport(text);
    const unclear = !safety && unclearWriting(text);
    const draft: Entry = {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      text: text.trim(),
      mood: unclear ? "unsure" : quietMood(text, {}, lang),
      ...(unclear ? { themeId: "unclear", suggestedReflection: UNCLEAR_REPLY[lang] } : {}),
      guidance: "local",
      feelings: {},
      safety,
      prefs: {
        language: settings.language,
        scriptureLanguage: settings.scriptureLanguage,
        tradition: settings.tradition,
        edition: settings.edition,
      },
    };
    try {
      let saved: Entry = draft;
      const done = await submitJournalEntry(draft, settings, [], {
        request: useAI ? () => requestFirstReply(text, settings) : undefined,
        resolve: resolveJournalResponse,
        save: async (value) => {
          saved = value;
        },
      });
      const reply = saved.response ?? (await resolveJournalResponse(done, settings, []));
      const kept = { ...done, response: reply };
      await savePendingFirstEntry({ entry: kept, aiConsented: useAI }).catch(() => {});
      // This phone has had its first screen: sign-in no longer sends it here,
      // and after onboarding the person goes straight to the church's doors.
      markDeviceIntroSeen();
      track("first_reply_shown", { ai: kept.guidance === "ai", language: lang });
      setEntry(kept);
      setResponse(reply);
      setStage("reply");
    } catch {
      setError(copy(lang, "unavailable"));
      setStage("write");
    } finally {
      lock.current = false;
    }
  }

  if (signedIn) return <Redirect href="/" />;
  if (stage === "reply" && entry && response) {
    const theme = journalTheme(entry).id;
    const replyWords = response.reflection || fallbackReply(lang, entry.mood, theme);
    return (
      <Screen header={false}>
        <View style={s.top}>
          <BrandMark size={44} />
        </View>
        <View style={s.letter}>
          <Text style={s.letterText} numberOfLines={6}>
            {entry.text}
          </Text>
        </View>
        {entry.safety ? (
          <Card>
            <Heading>{copy(lang, "supportTitle")}</Heading>
            <Body>{copy(lang, "supportDesc")}</Body>
            <HelpLine bare urgent />
          </Card>
        ) : (
          <View style={s.reply}>
            {consented && entry.aiUnavailable && <Body small>{w("noAI")}</Body>}
            {!!replyWords && <Text style={s.reflection}>{replyWords}</Text>}
            <View style={s.divider} />
            <Text style={s.label}>{w("forYou")}</Text>
            {response.verse ? (
              <>
                <Text style={s.verse}>{response.verse.text}</Text>
                <Text style={s.reference}>
                  {response.verse.reference}
                  <Text style={s.edition}> · {response.verse.editionName}</Text>
                </Text>
              </>
            ) : (
              <Body>{copy(lang, "unavailable")}</Body>
            )}
            <View style={s.divider} />
            <Text style={s.label}>{jc(lang, "smallStep")}</Text>
            <Text style={s.step}>{response.actionTitle}</Text>
            <Text style={s.invitation}>
              {displayedJournalInvitation(lang, theme, response.actionId, response.invitation)}
            </Text>
            {offersOngoingSupport(entry.text, theme) && <HelpLine gentle />}
            {theme === "harm" && <AbuseLine />}
          </View>
        )}
        <View style={s.save}>
          <Button
            title={w("save")}
            onPress={() => {
              track("first_reply_save_tapped");
              router.push("/sign-in");
            }}
          />
          <Body small>{w("saveSub")}</Body>
        </View>
      </Screen>
    );
  }

  return (
    <Screen header={false} keyboard>
      <View style={s.top}>
        <BrandMark size={56} />
        {/* The name, so someone arriving from an ad knows they're in the right app. */}
        <Text style={s.name}>GRACE & GATHER</Text>
      </View>
      <Text accessibilityRole="header" style={s.title}>
        {w("title")}
      </Text>
      <Text style={s.sub}>{w("sub")}</Text>
      <View style={s.letter}>
        <TextInput
          accessibilityLabel={w("title")}
          value={text}
          onChangeText={(value) => {
            setText(value);
            if (stage === "consent") setStage("write");
          }}
          placeholder={w("placeholder")}
          placeholderTextColor={letter.muted}
          multiline
          maxLength={FIRST_WRITE_LIMIT}
          editable={stage !== "working"}
          style={s.input}
        />
      </View>
      <Notice text={error} />
      {stage === "consent" ? (
        // The same permission and wording as in the app, asked at the moment
        // it matters. Nothing is sent until they tap Allow.
        <Card>
          <Subheading>{aiCopy(lang, "title")}</Subheading>
          <Body small>{aiCopy(lang, "benefit")}</Body>
          <Body small>{aiCopy(lang, "permissionSummary")}</Body>
          <Disclosure title={jc(lang, "aiPrivacy")}>
            <Body small>{aiCopy(lang, "consent")}</Body>
          </Disclosure>
          <Button title={aiCopy(lang, "allowGuidance")} onPress={() => void finish(true)} />
          <Button secondary title={aiCopy(lang, "continueWithout")} onPress={() => void finish(false)} />
        </Card>
      ) : (
        <Button
          title={stage === "working" ? aiCopy(lang, "working") : w("send")}
          loading={stage === "working"}
          disabled={stage === "working"}
          onPress={next}
        />
      )}
      {stage !== "working" && (
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            markDeviceIntroSeen();
            router.push("/sign-in");
          }}
          style={s.link}
        >
          <Text style={s.linkText}>{w("haveAccount")}</Text>
        </Pressable>
      )}
    </Screen>
  );
}

const s = StyleSheet.create({
  top: { alignItems: "center", marginTop: 8, gap: 12 },
  name: { color: colors.ink, fontSize: 15, letterSpacing: 3, fontWeight: "600", textAlign: "center" },
  title: { color: colors.ink, fontFamily: serif, fontSize: 29, lineHeight: 36, textAlign: "center" },
  sub: { color: colors.muted, fontSize: 16, lineHeight: 23, textAlign: "center" },
  letter: {
    backgroundColor: letter.paper,
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#C9A45C40",
    boxShadow: "0px 14px 34px rgba(0,0,0,.35)",
  },
  input: { minHeight: 160, color: letter.ink, fontFamily: serif, fontSize: 18, lineHeight: 27, textAlignVertical: "top" },
  letterText: { color: letter.ink, fontFamily: serif, fontSize: 16, lineHeight: 24 },
  reply: { gap: 14, paddingHorizontal: 4 },
  reflection: { fontSize: 17, lineHeight: 27, color: colors.ink },
  divider: { height: 1, backgroundColor: colors.line },
  label: { fontSize: 11, fontWeight: "700", letterSpacing: 1.8, textTransform: "uppercase", color: colors.goldInk },
  verse: { fontFamily: serif, fontSize: 22, lineHeight: 32, color: colors.ink },
  reference: { fontSize: 14, lineHeight: 21, fontWeight: "600", color: colors.ink },
  edition: { fontWeight: "400", color: colors.muted },
  step: { fontSize: 17, lineHeight: 24, fontWeight: "600", color: colors.ink },
  invitation: { fontSize: 16, lineHeight: 25, color: colors.ink },
  save: { gap: 10, marginTop: 8 },
  link: { minHeight: 44, justifyContent: "center", alignSelf: "center", paddingHorizontal: 8 },
  linkText: { color: colors.goldInk, fontSize: 15 },
});
