import { useEffect, useRef, useState } from "react";
import { isDiscussionId } from "../lib/discussion-link";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Screen, Body, Button, Notice, colors, serif } from "../components/quiet-ui";
import SignInForm from "../components/SignInForm";
import { useApp } from "../lib/state";
import { label } from "../lib/labels";
import { backend } from "../lib/backend";
import { isMemberSession } from "../lib/account";
import { Linking, Platform, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import BrandMark from "../components/BrandMark";
import TermsAgreementNotice from "../components/TermsAgreementNotice";
import { useDeviceIntroSeen } from "../lib/intro-seen";
import { useFirstLanguage } from "../lib/first-language";
import { track } from "../lib/analytics";

// One clear place to sign in. Every "Sign in" button leads here, and signing
// in returns the person to the screen they came from.
export default function SignIn() {
  const { discussion } = useLocalSearchParams<{ discussion?: string }>();
  const returning = isDiscussionId(discussion);
  const { profile, profileReady } = useApp();
  // Before onboarding, the phone's language; afterwards, the chosen one.
  const language = useFirstLanguage(profile),
    l = (k: string) => label(language, k);
  const introSeen = useDeviceIntroSeen();
  const tr = useInterfaceCopy();
  const [signedIn, setSignedIn] = useState<boolean | null>(null),
    [email, setEmail] = useState("");
  const wasSignedOut = useRef(false);
  useEffect(() => {
    void backend?.auth.getSession().then(({ data }) => {
      wasSignedOut.current = !isMemberSession(data.session);
      setSignedIn(isMemberSession(data.session));
      setEmail(data.session?.user.email ?? "");
    });
    const listener = backend?.auth.onAuthStateChange((_event, session) => {
      setSignedIn(isMemberSession(session));
      setEmail(session?.user.email ?? "");
      // Just signed in here: go straight back to what they were doing.
      if (isMemberSession(session) && wasSignedOut.current) {
        wasSignedOut.current = false;
        track("signed_in");
        if (!returning) leave();
      }
    });
    return () => listener?.data.subscription.unsubscribe();
  }, [returning]);
  // Counted once each time someone signed out sees this screen; not when a
  // new person is first sent on to the walk (they come back here after it).
  useEffect(() => {
    if (signedIn === false && introSeen !== null && (Platform.OS === "web" || returning || introSeen || router.canGoBack()))
      track("sign_in_viewed");
  }, [signedIn, introSeen, returning]);
  // A new person's very first screen is their first page to God: they write
  // how they feel and get a verse before any account, and "Save this to my
  // journal" leads back here. Not when they came from another screen (that
  // screen is where signing in returns them). The walk to the church is
  // still at /intro.
  if (signedIn && returning && !profileReady) return null;
  if (signedIn && returning)
    return <Redirect href={{ pathname: "/discussion", params: { topic: discussion } }} />;
  if (Platform.OS !== "web" && !returning && signedIn === false && introSeen === false && !router.canGoBack())
    return <Redirect href="/first-write" />;
  return (
    <Screen header={false} centered keyboard>
      <View
        style={{ width: "100%", maxWidth: 360, alignSelf: "center", gap: 24 }}
      >
        {!!signedIn && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("Back")}
            onPress={leave}
            style={{ alignSelf: "flex-start", padding: 8 }}
          >
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </Pressable>
        )}
        <View style={{ alignItems: "center", gap: 12, marginBottom: 10 }}>
          <BrandMark size={96} />
          <Text
            accessibilityRole="header"
            style={{
              color: colors.ink,
              fontSize: 15,
              letterSpacing: 3,
              fontWeight: "600",
              textAlign: "center",
            }}
          >
            GRACE & GATHER
          </Text>
        </View>
        <Text
          accessibilityRole="header"
          style={{
            color: colors.ink,
            fontFamily: serif,
            fontSize: 29,
            lineHeight: 36,
            textAlign: "center",
          }}
        >
          {l("signInOrJoin")}
        </Text>
        {signedIn === false && (
          <Text
            style={{
              color: colors.muted,
              fontSize: 16,
              lineHeight: 23,
              textAlign: "center",
              marginTop: -8,
            }}
          >
            {l("signInPurpose")}
          </Text>
        )}
        {!backend ? (
          <Notice text={l("unconnected")} />
        ) : signedIn ? (
          <>
            <Body>{l("signedInAs")}</Body>
            {!!email && <Body small>{email}</Body>}
            <Button title={l("continue")} onPress={leave} />
          </>
        ) : signedIn === false ? (
          <>
            <SignInForm chooseMethod language={language} />
            <TermsAgreementNotice language={language} action="signIn" />
          </>
        ) : null}
        {/* Privacy remains available before signing in. */}
        <View
          style={{
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: 4,
          }}
        >
          {Platform.OS === "web" && (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                void Linking.openURL("https://apps.apple.com/app/id6833897169")
              }
              style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
            >
              <Text style={{ color: colors.goldInk, fontSize: 14 }}>{l("getApp")}</Text>
            </Pressable>
          )}
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push("/privacy")}
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}
          >
            <Text style={{ color: colors.goldInk, fontSize: 14 }}>
              {l("privacy")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Screen>
  );
}
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}
