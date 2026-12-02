import { requireBackend } from "./backend";
import {
  disableGatheringPush,
  disableModeratorPush,
  disableMemberPush,
} from "./notifications";

export async function signOutOfAccount() {
  // Failed alert cleanup must not prevent sign-out. Journal data stays intact.
  await Promise.allSettled([
    disableGatheringPush(),
    disableModeratorPush(),
    disableMemberPush(),
  ]);
  const { error } = await requireBackend().auth.signOut();
  if (error) throw error;
}
