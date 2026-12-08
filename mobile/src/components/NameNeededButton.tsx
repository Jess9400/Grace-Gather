import { router } from "expo-router";
import { Button } from "./quiet-ui";
import { useApp } from "../lib/state";
import { NAME_ADD, isNameNeeded } from "../lib/profile-name";

/**
 * Under the "add your name" message: one tap opens the profile settings.
 * Saving there returns to this screen, with what was typed still in the box.
 */
export default function NameNeededButton({ message }: { message?: string | null }) {
  const { profile } = useApp();
  if (!isNameNeeded(message)) return null;
  return <Button title={NAME_ADD[profile.language]} onPress={() => router.push("/preferences")} />;
}
