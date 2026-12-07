import { router, useLocalSearchParams } from "expo-router";
import Discussions from "../components/Discussions";
import { Heading, Screen } from "../components/quiet-ui";
import { useUnreadCounts } from "../lib/notification-counts";
import { useInterfaceCopy } from "../lib/use-interface-copy";

export default function MyDiscussions() {
  const tr = useInterfaceCopy();
  const { focusTopic } = useLocalSearchParams<{ focusTopic?: string }>();
  const unread = useUnreadCounts()?.people.discussions;

  return (
    <Screen back home>
      <Heading>{tr("My discussions")}</Heading>
      <Discussions
        focusTopic={focusTopic}
        unread={unread}
        onOpen={(topic) => router.push({ pathname: "/discussion", params: { topic } })}
      />
    </Screen>
  );
}
