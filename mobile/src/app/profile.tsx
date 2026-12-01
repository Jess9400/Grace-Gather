import { AccountMenuRow } from "../components/AccountMenuContent";
import WidgetTip from "../components/WidgetTip";
import FriendSearchCard from "../components/FriendSearchCard";
import MembershipCard from "../components/MembershipCard";
import membershipCopy from "../lib/membership-copy.json";
import { CelestialAvatar } from "../components/MemberAvatar";
import { avatarVariant } from "../lib/avatar";
import { useCommunity } from "../lib/discussion-state";
import { q } from "../lib/quiet-copy";
import Disclosure from "../components/Disclosure";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { useEffect, useState } from "react";
import { Alert, Platform, StyleSheet, Switch, Text, View } from "react-native";
import {
  analyticsAvailable,
  shareUsageData,
  usageDataShared,
} from "../lib/analytics";
import { router } from "expo-router";
import {
  Screen,
  Heading,
  Body,
  Card,
  Subheading,
  Button,
  Field,
  Notice,
  External,
  colors,
  serif,
  switchColors,
} from "../components/quiet-ui";
import { APP_REVIEW_URL } from "../lib/app-rating";
import SignInForm from "../components/SignInForm";
import { useQuiet } from "../lib/quiet-state";
import { useApp } from "../lib/state";
import { canUseRemotePush } from "../lib/push-availability";
import { deleteConfirmationWord } from "../lib/delete-confirmation";
import { copy, editionsFor, languages } from "../lib/content";
import { label } from "../lib/labels";
import { backend, requireUser, requireBackend } from "../lib/backend";
import { termsCopy } from "../lib/terms-copy";
import {
  enableReminder,
  disableGatheringPush,
  disableModeratorPush,
  disableMemberPush,
  forgetMemberPush,
  forgetModeratorPush,
  disableReminder,
  remindersEnabled,
  registerGatheringPush,
} from "../lib/notifications";
// A message the person must read before the app moves on (e.g. before
// signing out, which leaves this screen at once).
function tellAndWait(message: string) {
  return new Promise<void>((resolve) => {
    if (Platform.OS === "web") {
      globalThis.alert?.(message);
      resolve();
      return;
    }
    Alert.alert(
      "Grace & Gather",
      message,
      [{ text: "OK", onPress: () => resolve() }],
      {
        cancelable: false,
      },
    );
  });
}
export default function Profile() {
  const tr = useInterfaceCopy();
  const [usageShared, setUsageShared] = useState(usageDataShared);
  const { userId } = useCommunity();
  const { clear } = useQuiet();
  const { profile, reset } = useApp(),
    t = (k: string) => copy(profile.language, k),
    l = (k: string) => label(profile.language, k);
  const [userEmail, setUserEmail] = useState(""),
    [signedIn, setSignedIn] = useState(false),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [reminder, setReminder] = useState(false),
    [confirmation, setConfirmation] = useState(""),
    [deleting, setDeleting] = useState<"account" | "local" | null>(null);
  useEffect(() => {
    void remindersEnabled().then(setReminder);
    void backend?.auth.getSession().then(({ data }) => {
      setSignedIn(!!data.session);
      setUserEmail(data.session?.user.email ?? "");
    });
    const listener = backend?.auth.onAuthStateChange((_event, session) => {
      setSignedIn(!!session);
      setUserEmail(session?.user.email ?? "");
    });
    return () => listener?.data.subscription.unsubscribe();
  }, []);
  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : t("socialError"));
    } finally {
      setBusy(false);
    }
  }
  // What the person told us when they first arrived, and nothing else.
  const place = [profile.city, profile.region].filter(Boolean).join(", ");
  const faith = profile.faithChoice;
  const facts: [string, string][] = [
    [
      tr("Tradition"),
      faith === "catholic" || faith === "protestant" || faith === "orthodox"
        ? t(faith)
        : faith === "exploring"
          ? q(profile.language, "exploring")
          : "",
    ],
    [tr("Your language"), languages[profile.language]],
    [
      tr("Your Bible"),
      editionsFor(profile).find((e) => e.id === profile.edition)?.name ?? "",
    ],
    [tr("Location"), place],
    ...(profile.email
      ? [[t("pEmail"), profile.email] as [string, string]]
      : []),
  ];
  return (
    <Screen back home>
      <Heading>{tr("Profile")}</Heading>
      <Notice text={notice} />
      <Card>
        <View style={s.who}>
          <CelestialAvatar
            variant={userId ? avatarVariant(userId) : 0}
            size={56}
          />
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={s.name}>{profile.name.trim() || tr("Friend")}</Text>
            {!!place && <Text style={s.place}>{place}</Text>}
          </View>
        </View>
        <View style={s.facts}>
          {facts.map(([title, value]) => (
            <View key={title} style={s.fact}>
              <Text style={s.factTitle}>{title}</Text>
              <Text style={s.factValue}>{value || tr("Not added yet")}</Text>
            </View>
          ))}
        </View>
        <Button
          secondary
          title={
            {
              en: "Edit profile & preferences",
              pt: "Editar perfil e preferências",
              es: "Editar perfil y preferencias",
              ru: "Изменить профиль и настройки",
            }[profile.language]
          }
          onPress={() => router.push("/preferences")}
        />
      </Card>
      {signedIn && <MembershipCard language={profile.language} />}
      {signedIn && (
        <FriendSearchCard
          language={profile.language}
          profileName={profile.name}
        />
      )}
      <Disclosure title={l("account")} initiallyOpen={!signedIn}>
        <Card>
          <Subheading>{signedIn ? l("welcomeBack") : l("signIn")}</Subheading>
          <Body small>{l("optionalAccount")}</Body>
          {!backend ? (
            <Notice text={l("unconnected")} />
          ) : signedIn ? (
            <>
              <Body>{userEmail}</Body>
              <Button
                secondary
                title={l("signOut")}
                onPress={() =>
                  void run(async () => {
                    // Turning off phone alerts needs the network; signing out
                    // must still work without it.
                    await disableGatheringPush().catch(() => {});
                    await disableModeratorPush().catch(() => {});
                    await disableMemberPush().catch(() => {});
                    const result = await requireBackend().auth.signOut();
                    if (result.error) throw result.error;
                  })
                }
              />
            </>
          ) : (
            <SignInForm />
          )}
        </Card>
      </Disclosure>
      <Card>
        <AccountMenuRow
          title={
            {
              en: "Phone alerts",
              pt: "Alertas no celular",
              es: "Alertas en el teléfono",
              ru: "Уведомления на телефоне",
            }[profile.language]
          }
          icon="notifications-outline"
          route={{ pathname: "/notifications", params: { settings: "1" } }}
        />
        <AccountMenuRow
          title={
            {
              en: "Journal backup & export",
              pt: "Exportar e fazer backup do diário",
              es: "Exportar y respaldar el diario",
              ru: "Экспорт и резервная копия дневника",
            }[profile.language]
          }
          icon="download-outline"
          route="/journal-export"
        />
        <AccountMenuRow
          title={l("restore")}
          icon="refresh-outline"
          route="/restore"
        />
      </Card>
      <WidgetTip language={profile.language} showOnWeb />
      {Platform.OS !== "web" && (
        <Card>
          <Subheading>{l("reminder")}</Subheading>
          <Button
            secondary
            title={l(reminder ? "reminderOff" : "reminderOn")}
            onPress={() =>
              void run(async () => {
                if (reminder) await disableReminder();
                else await enableReminder(profile.language);
                setReminder(!reminder);
              })
            }
          />
          {signedIn &&
            canUseRemotePush(
              Platform.OS,
              process.env.EXPO_PUBLIC_ANDROID_REMOTE_PUSH_ENABLED,
            ) && (
              <Button
                secondary
                title={t("gather")}
                onPress={() =>
                  void run(async () => {
                    await registerGatheringPush();
                    setNotice(t("saved"));
                  })
                }
              />
            )}
        </Card>
      )}
      {Platform.OS === "web" && (
        <Disclosure title={l("reminder")}>
          <Body small>
            {
              {
                en: "Set your evening reminder in the iPhone app.",
                pt: "Ative seu lembrete da noite no app para iPhone.",
                es: "Activa tu recordatorio nocturno en la app para iPhone.",
                ru: "Вечернее напоминание можно настроить в приложении для iPhone.",
              }[profile.language]
            }
          </Body>
        </Disclosure>
      )}
      {/* Anonymous usage data, which anyone can switch off. */}
      {analyticsAvailable() && (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Subheading>{tr("Share anonymous usage data")}</Subheading>
              <Body small>
                {tr(
                  "Helps us see which parts of Grace & Gather help people, such as whether journal entries are saved. Never what you write, pray or say.",
                )}
              </Body>
            </View>
            <Switch
              {...switchColors}
              accessibilityLabel={tr("Share anonymous usage data")}
              value={usageShared}
              onValueChange={(on) => {
                setUsageShared(on);
                void shareUsageData(on);
              }}
            />
          </View>
        </Card>
      )}
      <Disclosure title={tr("Delete data or account")}>
        <Card>
          {signedIn && (
            <Button
              secondary
              title={l("deleteAccount")}
              onPress={() => {
                setDeleting("account");
                setConfirmation("");
              }}
            />
          )}
          <Button
            secondary
            title={l("deleteLocal")}
            onPress={() => {
              setDeleting("local");
              setConfirmation("");
            }}
          />
          {deleting && (
            <>
              <Body>
                {l(deleting === "account" ? "deleteWarning" : "localDelete")}
              </Body>
              {deleting === "account" && (
                <>
                  <Body small>
                    {membershipCopy[profile.language].deletionNotice}
                  </Body>
                  <External
                    title={membershipCopy[profile.language].manage}
                    url="https://apps.apple.com/account/subscriptions"
                  />
                </>
              )}
              <Field
                label={l("confirmDelete")}
                value={confirmation}
                onChangeText={setConfirmation}
              />
              <Button
                disabled={
                  confirmation.trim() !==
                    deleteConfirmationWord(profile.language) || busy
                }
                title={l(
                  deleting === "account" ? "deleteAccount" : "deleteLocal",
                )}
                onPress={() =>
                  void run(async () => {
                    if (
                      confirmation.trim() !==
                      deleteConfirmationWord(profile.language)
                    )
                      return;
                    if (deleting === "account") {
                      const { client } = await requireUser();
                      const { data, error } = await client.functions.invoke(
                        "account-delete",
                        { body: { confirm: "DELETE" } },
                      );
                      if (error || !data?.deleted)
                        throw new Error(
                          "Account deletion did not complete. Please retry or contact support.",
                        );
                      // Signing out leaves this screen at once, so any last
                      // instruction has to be read before that.
                      if (data.appleRevokeRequired)
                        await tellAndWait(
                          tr(
                            "Your account has been deleted. Remove Grace & Gather under Sign in with Apple in your Apple Account settings.",
                          ),
                        );
                      await client.auth.signOut({ scope: "local" });
                      await forgetModeratorPush();
                      await forgetMemberPush();
                      setSignedIn(false);
                    } else {
                      await disableReminder();
                      await disableGatheringPush();
                      await disableModeratorPush();
                      await disableMemberPush();
                      await backend?.auth.signOut({ scope: "local" });
                      await reset();
                      clear();
                      router.replace("/onboarding");
                    }
                    setDeleting(null);
                  })
                }
              />
              <Button
                secondary
                title={t("cancel")}
                onPress={() => setDeleting(null)}
              />
            </>
          )}
        </Card>
      </Disclosure>
      {(Platform.OS === "ios" || Platform.OS === "web") && (
        <External
          title={
            {
              en: "Rate Grace & Gather",
              pt: "Avaliar o Grace & Gather",
              es: "Valorar Grace & Gather",
              ru: "Оценить Grace & Gather",
            }[profile.language]
          }
          url={APP_REVIEW_URL}
        />
      )}
      <Disclosure title={tr("Privacy and support")}>
        <Button
          secondary
          title={l("privacy")}
          onPress={() => router.push("/privacy")}
        />
        <Button
          secondary
          title={termsCopy[profile.language].title}
          onPress={() => router.push("/terms")}
        />
        <External
          title="hello@graceandgather.online"
          url="mailto:hello@graceandgather.online"
        />
      </Disclosure>
    </Screen>
  );
}
const s = StyleSheet.create({
  who: { flexDirection: "row", alignItems: "center", gap: 14 },
  name: { fontFamily: serif, fontSize: 24, lineHeight: 30, color: colors.ink },
  place: { fontSize: 14, lineHeight: 20, color: colors.cardMuted },
  facts: { borderTopWidth: 1, borderTopColor: colors.line },
  fact: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 16,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  factTitle: { fontSize: 14, lineHeight: 20, color: colors.cardMuted },
  factValue: {
    flex: 1,
    textAlign: "right",
    fontSize: 15,
    lineHeight: 21,
    color: colors.ink,
  },
});
