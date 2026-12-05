import { router, useLocalSearchParams } from "expo-router";
import { DiscussionComments } from "../components/Discussions";
import { Body, Button, Screen } from "../components/quiet-ui";
import { useApp } from "../lib/state";
import { useCommunity } from "../lib/discussion-state";
import { useInterfaceCopy } from "../lib/use-interface-copy";

export default function Discussion() {
  const { topic } = useLocalSearchParams<{ topic?: string }>();
  const { profile } = useApp();
  const { userId } = useCommunity();
  const tr = useInterfaceCopy();
  const name = profile.name.trim().slice(0, 40);
  if (!topic) return <Screen back home><Body>{tr("This discussion is no longer available.")}</Body></Screen>;
  if (!userId)
    return <Screen back home><Button title={tr("Sign in")} onPress={() => router.push("/sign-in")} /></Screen>;
  return <DiscussionComments key={topic} topicId={topic}
    myName={name.length >= 2 ? name : tr("Friend")}
    onBack={() => router.canGoBack() ? router.back() : router.replace({ pathname: "/(tabs)/explore", params: { category: "discussions" } })} />;
}
