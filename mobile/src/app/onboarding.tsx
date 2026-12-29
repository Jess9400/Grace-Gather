import { useEffect, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import {
  Screen,
  Heading,
  Body,
  Button,
  Chip,
  Row,
  Field,
  Notice,
  Card,
  Subheading,
  colors,
} from "../components/quiet-ui";
import { useApp } from "../lib/state";
import {
  copy,
  languages,
  type Language,
  type Profile,
  type Tradition,
  normalizeProfile,
  editionsFor,
  standInNote,
} from "../lib/content";
import { q } from "../lib/quiet-copy";
import { interfaceCopy } from "../lib/interface-copy";
import { label } from "../lib/labels";
import { TERMS_VERSION, TRADITION_QUESTION_VERSION } from "../lib/onboarding";
import TermsAgreementNotice from "../components/TermsAgreementNotice";
import { aiCopy, AI_CONSENT_VERSION } from "../lib/ai-copy";
import { jc } from "../lib/journal-copy";
import { backend } from "../lib/backend";
import { useSignedIn } from "../lib/account";
import { disableGatheringPush, disableMemberPush, disableModeratorPush } from "../lib/notifications";
import { deviceIntroSeen, markIntroDue } from "../lib/intro-seen";
import { requestChurchTour, showEntranceAgain } from "../lib/church-entrance";
import { useFirstLanguage } from "../lib/first-language";
import SignInForm from "../components/SignInForm";
import CommunityAIPermission from "../components/CommunityAIPermission";
import OnboardingNotifications from "../components/OnboardingNotifications";
import CountryPicker from "../components/CountryPicker";
import { Disclosure } from "../components/QuietControls";
import { track } from "../lib/analytics";
import { isDiscussionId } from "../lib/discussion-link";
import { NAME_HINT, nameTooShort } from "../lib/profile-name";
import { offerProAfterFirstEntry, readPendingFirstEntry } from "../lib/first-write";

const TRADITIONS: Tradition[] = ["catholic", "protestant", "orthodox"];
const chosen = (p: Profile) =>
  !!p.faithChoice && p.faithChoice !== "unspecified";

// Short steps: language and tradition (required, they shape the church and
// the Bible), then an optional name and city, then, when personal replies are
// on, an optional email so the first prayer can get one. Everything else,
// including the Bible edition, starts from sensible defaults in Preferences.
export default function Onboarding() {
  const { profile, saveProfile } = useApp();
  const { discussion, gathering, invite, speaker } = useLocalSearchParams<{
    discussion?: string;
    gathering?: string;
    invite?: string;
    speaker?: string;
  }>();
  // A new person starts in their phone's language; they can change it here.
  const firstLanguage = useFirstLanguage(profile);
  const [p, setP] = useState(() =>
    profile.onboarded || profile.language === firstLanguage
      ? profile
      : normalizeProfile({ ...profile, language: firstLanguage }),
  ),
    [step, setStep] = useState(0),
    [error, setError] = useState(""),
    [signOutError, setSignOutError] = useState(""),
    [busy, setBusy] = useState(false);
  const t = (k: string) => copy(p.language, k);
  const tr = (text: string) => interfaceCopy(p.language, text);
  const update = (v: Partial<Profile>) =>
    setP(normalizeProfile({ ...p, ...v }));
  // The Bible that the chosen language and tradition will give them.
  const bible = editionsFor(p).find((e) => e.id === p.edition);
  const signedIn = useSignedIn();
  // Ask for an email only when replies are on and there is an account to make.
  const askEmail =
    !!backend &&
    signedIn === false &&
    p.journalAIConsentVersion === AI_CONSENT_VERSION;
  const steps = askEmail || step === 2 ? 3 : 2;
  // Someone who wrote their first page before signing up: if they allowed AI
  // there, the same switch below starts on (they can still turn it off), and
  // the Pro offer follows once their page is in the journal.
  const [broughtPage, setBroughtPage] = useState(false);
  useEffect(() => {
    let active = true;
    void readPendingFirstEntry().then((pending) => {
      if (!active || !pending) return;
      setBroughtPage(true);
      if (pending.aiConsented)
        setP((current) => normalizeProfile({ ...current, journalAIConsentVersion: AI_CONSENT_VERSION }));
    });
    return () => {
      active = false;
    };
  }, []);

  async function finish() {
    if (nameTooShort(p.name)) {
      setError(NAME_HINT[p.language]);
      return;
    }
    setBusy(true);
    setError("");
    try {
      // Mark the walk to the church before the profile completes, so it is
      // waiting when the app opens the church. Someone who already walked it
      // before signing in goes straight to the doors and the first tour.
      if (await deviceIntroSeen()) {
        showEntranceAgain();
        requestChurchTour(true);
      } else await markIntroDue();
      // Set before the profile completes: the page joins the journal (and the
      // offer is shown) as soon as onboarding is saved.
      if (broughtPage) offerProAfterFirstEntry();
      await saveProfile({
        ...p,
        name: p.name.trim(),
        city: p.city.trim(),
        onboarded: true,
        traditionQuestionVersion: TRADITION_QUESTION_VERSION,
        termsVersion: TERMS_VERSION,
      });
      track("onboarding_completed", { tradition: p.tradition, language: p.language });
      router.replace(isDiscussionId(discussion)
        ? { pathname: "/discussion", params: { topic: discussion } }
        : isDiscussionId(gathering)
          ? { pathname: "/gathering/[id]", params: { id: gathering, invite, speaker } }
          : "/(tabs)");
    } catch {
      setError(t("pSaveError"));
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    if (!backend || busy) return;
    setBusy(true);
    setSignOutError("");
    try {
      await Promise.allSettled([
        disableGatheringPush(),
        disableMemberPush(),
        disableModeratorPush(),
      ]);
      const { error: authError } = await backend.auth.signOut({ scope: "local" });
      if (authError) throw authError;
      router.replace("/sign-in");
    } catch {
      setSignOutError({
        en: "Could not sign out. Please try again.",
        pt: "Não foi possível sair. Tente novamente.",
        es: "No se pudo cerrar sesión. Inténtalo de nuevo.",
        ru: "Не удалось выйти. Попробуйте ещё раз.",
      }[p.language]);
    } finally {
      setBusy(false);
    }
  }
  // Adding an email on the last step (by code or Apple) finishes onboarding.
  useEffect(() => {
    if (step !== 2 || !signedIn) return;
    const timer = setTimeout(() => void finish(), 0);
    return () => clearTimeout(timer);
    // finish reads the latest answers on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, signedIn]);

  return (
    <Screen>
      <Body small>
        {t("pStep")} {step + 1} / {steps}
      </Body>
      {step === 0 ? (
        <>
          <Heading>{t("pWelcome")}</Heading>
          <Body>{t("pWelcomeSub")}</Body>

          <Subheading>{tr("Your language")}</Subheading>
          <Row>
            {Object.entries(languages).map(([k, v]) => (
              <Chip
                compact
                key={k}
                title={v}
                selected={p.language === k}
                onPress={() =>
                  update({
                    language: k as Language,
                    scriptureLanguage: k as Language,
                  })
                }
              />
            ))}
          </Row>

          <Subheading>{tr("Your tradition")}</Subheading>
          <Row>
            {TRADITIONS.map((x) => (
              <Chip
                compact
                key={x}
                title={t(x)}
                selected={p.faithChoice === x}
                onPress={() => update({ tradition: x, faithChoice: x })}
              />
            ))}
            <Chip
              compact
              title={q(p.language, "exploring")}
              selected={p.faithChoice === "exploring"}
              onPress={() => update({ faithChoice: "exploring" })}
            />
          </Row>
          <Body small>
            {tr(
              "This shapes your church and the Bible you read. You can change it later.",
            )}
          </Body>
          {chosen(p) && (
            <View
              accessibilityLiveRegion="polite"
              style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
            >
              <Ionicons name="book-outline" size={18} color={colors.goldInk} />
              <View style={{ flex: 1 }}>
                <Body small>
                  {bible
                    ? `${tr("Your Bible")}: ${bible.name}`
                    : tr(
                        "No verified Bible for this tradition in this language yet. You can choose another language later.",
                      )}
                </Body>
                {!!standInNote(bible, p.tradition) && (
                  <Body small>{standInNote(bible, p.tradition)}</Body>
                )}
              </View>
            </View>
          )}
          <TermsAgreementNotice language={p.language} action="continue" />
          <Button
            title={t("pContinue")}
            disabled={!chosen(p)}
            onPress={() => { update({ termsVersion: TERMS_VERSION }); setStep(1); }}
          />
        </>
      ) : step === 2 ? (
        <>
          <Heading>{tr("A reply written for you")}</Heading>
          <Body>
            {tr(
              "Sign in to receive a reflection on what you write to God.",
            )}
          </Body>
          <SignInForm language={p.language} />
          <Notice text={error} />
          <Button
            secondary
            title={tr("Skip for now")}
            disabled={busy}
            onPress={() => void finish()}
          />
          <Button
            secondary
            title={t("pBack")}
            disabled={busy}
            onPress={() => setStep(1)}
          />
        </>
      ) : (
        <>
          <Heading>{tr("A little about you")}</Heading>
          <Body>
            {tr(
              "All fields are optional. Your city is enough to suggest local ways to help.",
            )}
          </Body>
          <Field
            label={t("pName")}
            value={p.name}
            maxLength={60}
            autoComplete="given-name"
            onChangeText={(name) => update({ name })}
          />
          {nameTooShort(p.name) && <Body small>{NAME_HINT[p.language]}</Body>}
          {/* The profile name is the name friends and groups see; the unique
              @username is chosen later, the first time they look for friends. */}
          <Body small>{tr("Friends and groups will see this name. You’ll choose an @username when you look for friends.")}</Body>
          <CountryPicker language={p.language} value={p.country} onChange={(country) => update({ country })} />
          <Field
            label={t("pCity")}
            value={p.city}
            maxLength={80}
            onChangeText={(city) => update({ city })}
          />
          <Card>
            <Subheading>{jc(p.language, "aiSetting")}</Subheading>
            <Body small>{jc(p.language, "aiShort")}</Body>
            <Disclosure title={jc(p.language, "aiPrivacy")}>
              <Body small>{aiCopy(p.language, "consent")}</Body>
            </Disclosure>
            <Row>
              <Chip
                compact
                title={jc(
                  p.language,
                  p.journalAIConsentVersion === AI_CONSENT_VERSION
                    ? "aiDisable"
                    : "aiEnable",
                )}
                selected={p.journalAIConsentVersion === AI_CONSENT_VERSION}
                onPress={() =>
                  update({
                    journalAIConsentVersion:
                      p.journalAIConsentVersion === AI_CONSENT_VERSION
                        ? undefined
                        : AI_CONSENT_VERSION,
                  })
                }
              />
            </Row>
          </Card>
          <CommunityAIPermission language={p.language} />
          <OnboardingNotifications language={p.language} />
          <Notice text={error} />
          <Button
            title={askEmail ? t("pContinue") : tr("Enter the church")}
            disabled={busy}
            onPress={() => {
              if (nameTooShort(p.name)) return setError(NAME_HINT[p.language]);
              if (askEmail) setStep(2);
              else void finish();
            }}
          />
          <Button
            secondary
            title={t("pBack")}
            disabled={busy}
            onPress={() => setStep(0)}
          />
        </>
      )}
      {signedIn && (
        <>
          <Notice text={signOutError} />
          <Button secondary title={label(p.language, "signOut")} disabled={busy} onPress={() => void signOut()} />
        </>
      )}
    </Screen>
  );
}
