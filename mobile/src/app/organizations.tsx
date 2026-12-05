import { Heading, Screen } from "../components/quiet-ui";
import NearYouOrganizations from "../components/NearYouOrganizations";
import { useApp } from "../lib/state";
import { copy } from "../lib/content";

export default function Organizations() {
  const { profile } = useApp();
  return (
    <Screen back home>
      <Heading>{copy(profile.language, "pNearYou")}</Heading>
      <NearYouOrganizations />
    </Screen>
  );
}
