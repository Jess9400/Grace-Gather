import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ComponentRef } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TextAction } from "./CommunityControls";
import { colors } from "./quiet-ui";

type Props = {
  label: string;
  removeLabel: string;
  blockLabel: string;
  disabled: boolean;
  onRemove: () => void;
  onBlock: () => void;
};

export default function FriendOptions({ label, removeLabel, blockLabel, disabled, onRemove, onBlock }: Props) {
  const anchor = useRef<ComponentRef<typeof Pressable>>(null);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const menuWidth = Math.min(240, width - 24);
  const close = () => setPosition(null);
  function open() {
    anchor.current?.measureInWindow((x, y, w, h) => {
      if (!w || !h) return;
      const above = y - insets.top - 12;
      const below = height - insets.bottom - y - h - 12;
      const opensBelow = below >= 116 || below >= above;
      setPosition({
        left: Math.max(12, Math.min(x + w - menuWidth, width - menuWidth - 12)),
        top: opensBelow ? y + h + 4 : undefined,
        bottom: opensBelow ? undefined : height - y + 4,
        maxHeight: Math.max(44, opensBelow ? below : above),
      });
    });
  }
  return (
    <>
      <Pressable ref={anchor} accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ expanded: !!position, disabled }} disabled={disabled}
        onPress={open} style={s.trigger}>
        <Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} accessible={false} />
      </Pressable>
      {!!position && (
        <Modal transparent statusBarTranslucent navigationBarTranslucent visible onRequestClose={close}>
          <View style={s.overlay}>
            <Pressable accessible={false} importantForAccessibility="no" onPress={close} style={StyleSheet.absoluteFill} />
            <View accessibilityViewIsModal accessibilityLabel={label} style={[s.menu, position, { width: menuWidth }]}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.actions}>
                <TextAction title={removeLabel} icon="person-remove-outline" disabled={disabled}
                  onPress={() => { close(); onRemove(); }} />
                <TextAction title={blockLabel} icon="ban-outline" disabled={disabled}
                  onPress={() => { close(); onBlock(); }} />
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}

const s = StyleSheet.create({
  trigger: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  overlay: { flex: 1 },
  menu: {
    position: "absolute",
    borderRadius: 14,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    boxShadow: "0 8px 24px #0005",
    elevation: 6,
  },
  actions: { padding: 10, gap: 4 },
});
