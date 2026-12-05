import ActionOptions from "./ActionOptions";

type Props = {
  label: string;
  removeLabel: string;
  blockLabel: string;
  disabled: boolean;
  onRemove: () => void;
  onBlock: () => void;
};

export default function FriendOptions({ label, removeLabel, blockLabel, disabled, onRemove, onBlock }: Props) {
  return (
    <ActionOptions
      label={label}
      disabled={disabled}
      actions={[
        { title: removeLabel, icon: "person-remove-outline", onPress: onRemove },
        { title: blockLabel, icon: "ban-outline", onPress: onBlock },
      ]}
    />
  );
}
