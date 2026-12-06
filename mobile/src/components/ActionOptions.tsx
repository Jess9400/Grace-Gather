import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ComponentProps, type ComponentRef, type ReactNode } from "react";
import { Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TextAction } from "./CommunityControls";
import { colors } from "./quiet-ui";

export type ActionOption = {
  title: string;
  icon: ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
  destructive?: boolean;
  confirmation?: { message: string; cancelLabel: string };
};

export function ActionMenuPanel({ children, label, onClose, style }: {
  children: ReactNode;
  label?: string;
  onClose: () => void;
  style: ComponentProps<typeof View>["style"];
}) {
  return (
    <View accessibilityViewIsModal accessibilityLabel={label} onAccessibilityEscape={onClose}
      style={[s.menu, style]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.actions}>
        {children}
      </ScrollView>
    </View>
  );
}

function runAction({ title, onPress, confirmation, destructive }: ActionOption) {
  if (!confirmation) {
    onPress();
  } else if (Platform.OS === "web") {
    if (window.confirm(confirmation.message)) onPress();
  } else {
    Alert.alert(title, confirmation.message, [
      { text: confirmation.cancelLabel, style: "cancel" },
      { text: title, style: destructive ? "destructive" : "default", onPress },
    ]);
  }
}

export default function ActionOptions({ label, actions, disabled = false }: {
  label: string;
  actions: ActionOption[];
  disabled?: boolean;
}) {
  const anchor = useRef<ComponentRef<typeof Pressable>>(null);
  const afterDismiss = useRef<(() => void) | undefined>(undefined);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number; maxHeight: number } | null>(null);
  const [visible, setVisible] = useState(false);
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const menuWidth = Math.min(240, width - insets.left - insets.right - 24);

  function open() {
    anchor.current?.measureInWindow((x, y, w, h) => {
      if (!w || !h) return;
      const above = y - insets.top - 16;
      const below = height - insets.bottom - y - h - 16;
      const desiredHeight = 20 + actions.length * 44 + (actions.length - 1) * 4;
      const opensBelow = below >= desiredHeight || below >= above;
      setPosition({
        left: Math.max(insets.left + 12, Math.min(x + w - menuWidth, width - insets.right - menuWidth - 12)),
        top: opensBelow ? y + h + 4 : undefined,
        bottom: opensBelow ? undefined : height - y + 4,
        maxHeight: Math.max(44, opensBelow ? below : above),
      });
      setVisible(true);
    });
  }

  function close(action?: () => void) {
    if (!visible) return;
    setVisible(false);
    // On iOS, an action can open a native alert once the menu has dismissed.
    if (Platform.OS === "ios") afterDismiss.current = action;
    else action?.();
  }

  function finishDismissal() {
    const action = afterDismiss.current;
    afterDismiss.current = undefined;
    action?.();
  }

  if (!actions.length) return null;
  return (
    <>
      <Pressable
        ref={anchor}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ expanded: visible, disabled }}
        disabled={disabled}
        onPress={open}
        style={s.trigger}
      >
        <Ionicons name="ellipsis-horizontal" size={22} color={colors.muted} accessible={false} />
      </Pressable>
      {position && (
        <Modal
          transparent
          statusBarTranslucent
          navigationBarTranslucent
          visible={visible}
          onRequestClose={() => close()}
          onDismiss={finishDismissal}
        >
          <View style={s.overlay}>
            <Pressable accessible={false} importantForAccessibility="no" onPress={() => close()} style={StyleSheet.absoluteFill} />
            <ActionMenuPanel label={label} onClose={() => close()} style={[position, { width: menuWidth }]}>
              {actions.map((action) => (
                <TextAction key={action.icon} title={action.title} icon={action.icon}
                  destructive={action.destructive} disabled={disabled} onPress={() => close(() => runAction(action))} />
              ))}
            </ActionMenuPanel>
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
