import { Redirect, router, useLocalSearchParams } from "expo-router";
import { DiscussionComments } from "../components/Discussions";
import { Body, Button, Screen } from "../components/quiet-ui";
import { useApp } from "../lib/state";
import { isDiscussionId } from "../lib/discussion-link";
import { hasCompletedOnboarding } from "../lib/onboarding";
import { useSignedIn } from "../lib/account";
import { useInterfaceCopy } from "../lib/use-interface-copy";

export default function Discussion() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useApp();
  const signedIn = useSignedIn();
  const tr = useInterfaceCopy();
  const name = profile.name.trim().slice(0, 40);
  if (!isDiscussionId(topic)) return <Screen back home><Body>{tr("This discussion is no longer available.")}</Body></Screen>;
  if (!signedIn)
    return <Screen back home><Button title={tr("Sign in")} onPress={() => router.push("/sign-in")} /></Screen>;
  if (!hasCompletedOnboarding(profile))
    return <Redirect href={{ pathname: "/onboarding", params: { discussion: topic } }} />;
  return <DiscussionComments key={topic} topicId={topic}
    // The name in the profile, whatever its length: "T" is a name too.
    myName={name || tr("Friend")}
    onBack={() => router.canGoBack() ? router.back() : router.replace({ pathname: "/(tabs)/explore", params: { category: "discussions" } })} />;
}
