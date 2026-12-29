import { observeAdPermission } from "../lib/meta-events";
import ProPaywall from "../components/ProPaywall";
import JournalCleanupNotice from "../components/JournalCleanupNotice";
import { ActivityIndicator, Platform, View } from "react-native";
import BrandMark from "../components/BrandMark";
import { AudioRoomProvider } from "../lib/audio-room";
import ActiveRoomBar from "../components/ActiveRoomBar";
import { isDiscussionId } from "../lib/discussion-link";
import { Stack, useGlobalSearchParams, useSegments } from "expo-router";
import { QuietProvider } from "../lib/quiet-state";
import { StatusBar } from "expo-status-bar";
import { AppProvider, useApp } from "../lib/state";
import { Screen, Body, Button, External, colors } from "../components/ui";
import { hasCompletedOnboarding } from "../lib/onboarding";
import { CommunityProvider } from "../lib/discussion-state";
import { NotificationCountsProvider } from "../lib/notification-counts";
import { useAccountSession } from "../lib/account";
import { label } from "../lib/labels";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import ModeratorPushListener from "../components/ModeratorPushListener";
import AppRatingListener from "../components/AppRatingListener";
import IntroHandoff from "../components/IntroHandoff";
import { useVerseWidget } from "../lib/use-verse-widget";
import { useEffect } from "react";
import { christmasSeason } from "../lib/church-calendar";
import type { Session } from "@supabase/supabase-js";
import { backend } from "../lib/backend";
import { identifyAccount, startAnalytics } from "../lib/analytics";
import { refreshReminder } from "../lib/notifications";
import WriteAskHost from "../components/WriteAskHost";
import FirstEntryHandoff from "../components/FirstEntryHandoff";

function Routes() {
  const {
    ready,
    error,
    profile,
    profileReady,
    profileUnavailable,
    retryProfile,
  } = useApp();
  const { signedIn, unavailable: sessionUnavailable, retry: retrySession } = useAccountSession();
  const widgetProfileReady = signedIn && ready && profileReady && !profileUnavailable && hasCompletedOnboarding(profile);
  useVerseWidget(signedIn === false ? null : widgetProfileReady ? profile.edition : undefined);
  // The evening reminder plans two weeks ahead; plan again on each start.
  useEffect(() => {
    if (widgetProfileReady) void refreshReminder(profile.language).catch(() => {});
  }, [widgetProfileReady, profile.language]);
  // On the website the browser tab wears the Christmas emblem in season.
  useEffect(() => {
    if (Platform.OS !== "web" || !christmasSeason(new Date())) return;
    const page = globalThis.document;
    if (!page) return;
    let icon = page.querySelector<HTMLLinkElement>("link[rel~='icon']");
    if (!icon) {
      icon = page.createElement("link");
      icon.rel = "icon";
      page.head.appendChild(icon);
    }
    icon.type = "image/png";
    icon.href = "/favicon-christmas.png";
  }, []);
  const segments = useSegments();
  const { discussion } = useGlobalSearchParams();
  // Keep the public sign-in route mounted while the member profile loads.
  // Remounting the navigator here discards the shared thread on web.
  const joiningThread = segments[0] === "sign-in" && isDiscussionId(discussion);
  const legacy = segments.some((s) => s === "confession");
  const tr = useInterfaceCopy();
  if (error)
    return (
      <Screen>
        <Body>{tr(error)}</Body>
        <External
          title={tr("Contact Grace & Gather")}
          url="mailto:hello@graceandgather.online"
        />
      </Screen>
    );
  if (sessionUnavailable)
    return (
      <Screen>
        <Body>{label(profile.language, "authNetworkError")}</Body>
        <Button title={tr("Retry")} onPress={retrySession} />
      </Screen>
    );
  if (!ready || signedIn === null || (signedIn && !profileReady && !joiningThread))
    return (
      <View style={{ flex: 1, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center", gap: 24 }}>
        <BrandMark size={76} />
        <ActivityIndicator color={colors.gold} accessibilityLabel={tr("Loading")} />
      </View>
    );
  if (signedIn && profileUnavailable)
    return (
      <Screen>
        <Body>
          {tr(
            "Could not load your profile. Please check your connection and try again.",
          )}
        </Body>
        <Button title={tr("Try again")} onPress={() => void retryProfile()} />
      </Screen>
    );
  return (
    <>
      <StatusBar style="light" />
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: legacy ? colors.paper : "#1B1612",
            },
          }}
        >
          <Stack.Screen name="sign-in" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="terms" />
          <Stack.Screen name="help" />
          <Stack.Screen name="restore" />
          <Stack.Screen name="discussion" />
          <Stack.Screen name="gathering/index" />
          <Stack.Screen name="gathering/[id]" />
          {/* A preview page with nothing private on it: it opens without signing in. */}
          <Stack.Screen name="intro" />
          {/* A new person's first page, before any account: nothing private on it yet. */}
          <Stack.Screen name="first-write" />
          <Stack.Protected guard={signedIn} redirectTo="/sign-in">
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="account" />
            <Stack.Protected
              guard={hasCompletedOnboarding(profile)}
              redirectTo="/onboarding"
            >
              {[
                "index",
                "(tabs)",
                "admin/index",
                "friends",
                "moderation",
                "my-calendar",
                "my-activity",
                "notifications",
                "profile",
                "study",
                "advent",
                "week",
                "week-people",
                "week-suggest",
                "gather-calendar",
                "groups",
                "discussions",
                "all-discussions",
                "pro",
                "library",
                "community",
                "prayers",
                "diary",
                "candle",
                "entry/[id]",
                "verse/[id]",
                "preferences",
                "practices",
                "pray",
                "giving",
                "history",
                "journal-export",
                "organizations",
                "course/[id]",
                "story/[id]",
                "gathering/create",
                "testimonies/edit",
                "testimonies/index",
                "testimonies/review",
                "staff",
              ].map((name) => (
                <Stack.Screen key={name} name={name} />
              ))}
            </Stack.Protected>
          </Stack.Protected>
        </Stack>
      </View>
      <JournalCleanupNotice compact />
      <ActiveRoomBar />
      <ModeratorPushListener />
      <ProPaywall />
      {signedIn && hasCompletedOnboarding(profile) && <AppRatingListener />}
      <IntroHandoff />
      <FirstEntryHandoff />
    </>
  );
}
// Links analytics to the signed-in account's anonymous ID, and forgets it on
// sign-out. Guests and anonymous sessions stay unnamed.
function AnalyticsAccount() {
  useEffect(observeAdPermission, []);
  useEffect(() => {
    // Starts analytics as the app opens, so app opens are counted too.
    startAnalytics();
    if (!backend) return;
    const name = (session: Session | null) => {
      const user = session?.user;
      return user && !user.is_anonymous ? user.id : null;
    };
    void backend.auth
      .getSession()
      .then(({ data }) => {
        const id = name(data.session);
        if (id) identifyAccount(id);
      })
      .catch(() => {});
    const { data } = backend.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") identifyAccount(null);
      else if (event === "SIGNED_IN") {
        const id = name(session);
        if (id) identifyAccount(id);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}

export default function Layout() {
  return (
    <AppProvider>
      <AnalyticsAccount />
      <QuietProvider>
        <CommunityProvider>
          <NotificationCountsProvider>
            <AudioRoomProvider>
              <Routes />
              {Platform.OS === "web" && <WriteAskHost />}
            </AudioRoomProvider>
          </NotificationCountsProvider>
        </CommunityProvider>
      </QuietProvider>
    </AppProvider>
  );
}
