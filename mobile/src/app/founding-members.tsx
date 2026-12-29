// Never expose an external purchase path in a native bundle.
import { Redirect } from "expo-router";
export default function FoundingMembers() {
  return <Redirect href="/" />;
}
