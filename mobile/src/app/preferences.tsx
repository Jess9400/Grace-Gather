import LetterOptions from "../components/LetterOptions";
import { Switch, View } from "react-native";
import { automaticCleanupSupported } from "../lib/storage";
import { journalCopy } from "../lib/journal-library-copy";
import { aiCopy, AI_CONSENT_VERSION } from "../lib/ai-copy";
import { jc } from "../lib/journal-copy";
import { Disclosure } from "../components/CommunityControls";
import { useState } from "react";
import { router } from "expo-router";
import {
  Screen,
  Heading,
  Subheading,
  Body,
  Button,
  Chip,
  Row,
  Field,
  Notice,
  Card,
  switchColors,
} from "../components/quiet-ui";
import { useApp } from "../lib/state";
import {
  copy,
  languages,
  editionsFor,
  standInNote,
  normalizeProfile,
  type Language,
  type Profile,
  type Tradition,
} from "../lib/content";
import { q } from "../lib/quiet-copy";
import { interfaceCopy } from "../lib/interface-copy";
import {
  CommunityAIChoice,
  useCommunityAIPreference,
} from "../components/CommunityAIPermission";
import CountryPicker from "../components/CountryPicker";
import { NAME_HINT, nameTooShort } from "../lib/profile-name";

const TRADITIONS: Tradition[] = ["catholic", "protestant", "orthodox"];
const validEmail = (email: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

// Everything chosen during onboarding, shown as it is now. Change any one
// thing and save; nothing walks you through the questions again.
export default function Preferences() {
  const { profile, saveProfile } = useApp();
  const [p, setP] = useState(profile),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const t = (k: string) => copy(p.language, k);
  const tr = (text: string) => interfaceCopy(p.language, text);
  const update = (v: Partial<Profile>) => {
    setSaved(false);
    setError("");
    setP(normalizeProfile({ ...p, ...v }));
  };
  const community = useCommunityAIPreference(p.language);
  const [communityDraft, setCommunityDraft] = useState<boolean | null>(null);
  const communityChanged =
    communityDraft !== null && communityDraft !== community.allowed;
  const changed =
    communityChanged || JSON.stringify(p) !== JSON.stringify(profile);
  const editions = editionsFor(p);

  async function save() {
    if (nameTooShort(p.name)) {
      setError(NAME_HINT[p.language]);
      return;
    }
    if (p.emailConsent && !validEmail(p.email)) {
      setError(t("pEmailConsent"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const next = {
        ...p,
        name: p.name.trim(),
        city: p.city.trim(),
        email: p.email.trim(),
      };
      if (communityChanged) await community.save(communityDraft!);
      await saveProfile(next);
      setP(normalizeProfile(next));
      setSaved(true);
      // Saved: go back to the Profile, which shows the new choices. A failed
      // save stays here with its message, so nothing typed is lost.
      if (router.canGoBack()) router.back();
      else router.replace("/profile");
    } catch {
      setError(tr("Could not save. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen back home>
      <Heading>{tr("Profile and preferences")}</Heading>

      <Card>
        <Field
          label={tr("Display name")}
          value={p.name}
          maxLength={60}
          autoComplete="given-name"
          onChangeText={(name) => update({ name })}
        />
        {nameTooShort(p.name) && <Body small>{NAME_HINT[p.language]}</Body>}
        <Body small>{tr("Friends see this name on your profile and in chats.")}</Body>
      </Card>

      <Card>
        <Subheading>{jc(p.language, "aiSetting")}</Subheading>
        <Body small>
          {
            {
              en: "A verse and a small step chosen for what you write. Uses an external AI service when enabled.",
              pt: "Um versículo e um pequeno passo para o que você escreve. Usa um serviço externo de IA quando ativado.",
              es: "Un versículo y un pequeño paso para lo que escribes. Usa un servicio externo de IA cuando está activado.",
              ru: "Стих и маленький шаг в ответ на вашу запись. При включении используется внешний сервис ИИ.",
            }[p.language]
          }
        </Body>
        <Disclosure title={jc(p.language, "aiPrivacy")}>
          <Body small>{aiCopy(p.language, "consent")}</Body>
        </Disclosure>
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
      </Card>
      <CommunityAIChoice
        compact
        language={p.language}
        allowed={communityDraft ?? community.allowed}
        busy={busy || community.busy || !community.loaded}
        error={community.error}
        onRetry={community.onRetry}
        onChange={() => {
          setCommunityDraft(!(communityDraft ?? community.allowed));
          setSaved(false);
          setError("");
        }}
      />

      <Card>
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
      </Card>

      <Card>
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
          {tr("This shapes your church and the Bible you read.")}
        </Body>
      </Card>

      <Card>
        <Subheading>{tr("Your Bible")}</Subheading>
        {editions.length > 1 && (
          <Row>
            {editions.map((e) => (
              <Chip
                compact
                key={e.id}
                title={e.name}
                selected={e.id === p.edition}
                onPress={() => update({ edition: e.id })}
              />
            ))}
          </Row>
        )}
        {editions.length === 1 && <Body small>{editions[0].name}</Body>}
        {!!standInNote(
          editions.find((e) => e.id === p.edition),
          p.tradition,
        ) && (
          <Body small>
            {standInNote(
              editions.find((e) => e.id === p.edition),
              p.tradition,
            )}
          </Body>
        )}
        {!editions.length && <Notice text={t("unavailable")} />}
      </Card>

      <Card>
        <Subheading>{tr("Location")}</Subheading>
        <CountryPicker
          language={p.language}
          value={p.country}
          onChange={(country) => update({ country })}
        />
        <Field
          label={t("pCity")}
          value={p.city}
          maxLength={80}
          onChangeText={(city) => update({ city })}
        />
        <Field
          label={t("pRegion") + (p.country === "BR" ? " (SP, RJ…)" : "")}
          autoCapitalize="characters"
          value={p.region}
          maxLength={80}
          onChangeText={(region) => update({ region: region.toUpperCase() })}
        />
      </Card>

      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
          <View style={{ flex: 1 }}>
            <Subheading>{journalCopy(p.language, "cleanupSetting")}</Subheading>
          </View>
          <Switch
            {...switchColors}
            accessibilityLabel={journalCopy(p.language, "cleanupSetting")}
            disabled={!automaticCleanupSupported}
            value={p.deleteJournalChatsAfter90Days === true}
            onValueChange={(value) =>
              update({ deleteJournalChatsAfter90Days: value })
            }
          />
        </View>
        {automaticCleanupSupported ? (
          <Disclosure compact title={jc(p.language, "aiPrivacy")}>
            <Body small>{journalCopy(p.language, "cleanupInfo")}</Body>
          </Disclosure>
        ) : (
          <Body small>{journalCopy(p.language, "cleanupUnavailable")}</Body>
        )}
      </Card>
      <LetterOptions lang={profile.language} />
      <Notice text={error} />
      {saved && !changed && <Notice text={tr("Saved.")} />}
      <Button
        title={tr("Save changes")}
        disabled={busy || community.busy || !changed}
        onPress={() => void save()}
      />
    </Screen>
  );
}
