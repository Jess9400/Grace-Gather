import ActionOptions, { type ActionOption } from "./ActionOptions";
import type { Language } from "../lib/content";
import { friendCopy } from "../lib/friends-copy";
import { interfaceCopy } from "../lib/interface-copy";

type Props = {
  label: string;
  language: Language;
  disabled: boolean;
  onRemove: () => void;
  onBlock: () => void;
};

export function friendManagementActions(language: Language, onRemove: () => void, onBlock: () => void): ActionOption[] {
  const cancelLabel = interfaceCopy(language, "Cancel");
  return [
    {
      title: friendCopy(language, "Remove friend"),
      icon: "person-remove-outline",
      onPress: onRemove,
      destructive: true,
      confirmation: { message: friendCopy(language, "Remove this friend?"), cancelLabel },
    },
    {
      title: friendCopy(language, "Block"),
      icon: "ban-outline",
      onPress: onBlock,
      destructive: true,
      confirmation: { message: friendCopy(language, "Block this person?"), cancelLabel },
    },
  ];
}

export default function FriendOptions({ label, language, disabled, onRemove, onBlock }: Props) {
  return (
    <ActionOptions
      label={label}
      disabled={disabled}
      actions={friendManagementActions(language, onRemove, onBlock)}
    />
  );
}
