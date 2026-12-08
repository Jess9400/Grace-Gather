import { Redirect, useLocalSearchParams } from "expo-router";
import { Body, Screen } from "../../components/quiet-ui";
import { useInterfaceCopy } from "../../lib/use-interface-copy";
import { isDiscussionId } from "../../lib/discussion-link";

export default function SharedGathering() {
  const params = useLocalSearchParams<{ id?: string; invite?: string; speaker?: string }>();
  const tr = useInterfaceCopy();
  if (!isDiscussionId(params.id)) {
    return <Screen back home><Body>{tr("This gathering is no longer available.")}</Body></Screen>;
  }
  return <Redirect href={{ pathname: "/gathering/[id]", params }} />;
}
