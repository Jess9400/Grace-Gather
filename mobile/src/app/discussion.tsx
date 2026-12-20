import { Redirect, router, useLocalSearchParams } from "expo-router";
import SharedDiscussion from "../components/SharedDiscussion";
import { DiscussionComments } from "../components/Discussions";
import { Body, Screen } from "../components/quiet-ui";
import { useApp } from "../lib/state";
import { isDiscussionId } from "../lib/discussion-link";
import { hasCompletedOnboarding } from "../lib/onboarding";
import { useSignedIn } from "../lib/account";
import { useInterfaceCopy } from "../lib/use-interface-copy";
import { usableName } from "../lib/profile-name";

export default function Discussion() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useApp();
  const signedIn = useSignedIn();
  const tr = useInterfaceCopy();
  // One or two letters is not a name others can be shown.
  const name = usableName(profile.name);
  if (!isDiscussionId(topic)) return <Screen back home><Body>{tr("This discussion is no longer available.")}</Body></Screen>;
  if (signedIn === null) return null;
  if (!signedIn) return <SharedDiscussion key={topic} topic={topic} />;
  if (!hasCompletedOnboarding(profile))
    return <Redirect href={{ pathname: "/onboarding", params: { discussion: topic } }} />;
  return <DiscussionComments key={topic} topicId={topic}
    // No placeholder name: posting asks for a real one (see discussion-state).
    myName={name}
    onBack={() => router.canGoBack() ? router.back() : router.replace({ pathname: "/(tabs)/explore", params: { category: "discussions" } })} />;
}
