import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import IntroWalk from "../components/IntroWalk";
import { useApp } from "../lib/state";
import { isOrthodox, isProtestant } from "../lib/church-calendar";
import { markDeviceIntroSeen, markIntroSeen } from "../lib/intro-seen";
import { useFirstLanguage } from "../lib/first-language";
import { showEntranceAgain, requestFirstChurchTour } from "../lib/church-entrance";
import { useSignedIn } from "../lib/account";
import { hasCompletedOnboarding } from "../lib/onboarding";
import { beginIntroHandoff } from "../lib/intro-handoff";
import {
  introCopy,
  type IntroChurch,
  type IntroLanguage,
} from "../lib/intro-walk";
import { track } from "../lib/analytics";

const churches: IntroChurch[] = ["catholic", "orthodox", "protestant"];

// The first-visit intro. A new person sees it first, before signing in, in
// their phone's language, so the very first screen says what the app is; it
// then leads to sign-in, and after onboarding they go straight to the
// church's doors. Someone who signed in without it sees it once after
// onboarding instead (the tabs send them here), with their own church. It can
// also be opened directly at /intro; ?church=orthodox and ?lang=ru show the
// other versions. Opening the door (or skipping) leads to the church's own
// doors, which the person opens to go in.
export default function Intro() {
  const { profile } = useApp();
  const signedIn = useSignedIn();
  const firstLanguage = useFirstLanguage(profile);
  const asked = useLocalSearchParams<{ church?: string; lang?: string }>();
  const church =
    churches.find((name) => name === asked.church) ??
    (isOrthodox(profile)
      ? "orthodox"
      : isProtestant(profile)
        ? "protestant"
        : "catholic");
  const language: IntroLanguage =
    asked.lang && asked.lang in introCopy
      ? (asked.lang as IntroLanguage)
      : firstLanguage;
  return (
    <View style={{ flex: 1, backgroundColor: "#05060C" }}>
      <IntroWalk
        language={language}
        church={church}
        onDone={(moment) => {
          // Remembered first, so the church does not send them back here.
          markIntroSeen();
          markDeviceIntroSeen();
          track("intro_finished", { skipped: moment === undefined });
          // Before signing in, the door leads to sign-in. A new member gets the
          // doors and the first tour after onboarding; someone signing back in
          // goes straight in, without a tour.
          if (signedIn === false) {
            router.replace("/sign-in");
            return;
          }
          showEntranceAgain();
          requestFirstChurchTour();
          if (
            signedIn &&
            hasCompletedOnboarding(profile) &&
            moment !== undefined
          ) {
            beginIntroHandoff({ church, language, moment });
          }
          router.replace("/(tabs)");
        }}
      />
    </View>
  );
}
