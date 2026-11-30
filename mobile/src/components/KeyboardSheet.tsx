import { useRef, type ComponentProps, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSheetKeyboardReveal } from "../lib/keyboard-reveal";

// Pop-up sheets live in their own layer, outside the page's keyboard
// handling, so on iPhone the keyboard used to cover their fields and buttons.
//
// `KeyboardLift` goes straight inside a <Modal>: when the keyboard opens, the
// whole sheet rises with it, in one movement at the keyboard's own speed, and
// settles back when it closes. A sheet sized as a share of the screen (90%)
// shrinks to the space above the keyboard instead of running off the top.
export function KeyboardLift({ children }: { children: ReactNode }) {
  if (Platform.OS !== "ios") return <View style={{ flex: 1 }}>{children}</View>;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      {children}
    </KeyboardAvoidingView>
  );
}

// The sheet's scroll area. If the field someone tapped is still hidden after
// the sheet has risen (a long sheet), it scrolls just enough to show the
// field and the button under it, and not at all otherwise. Taps on buttons
// work while the keyboard is open; dragging the content puts it away.
export function SheetScroll({
  ref,
  onScroll,
  ...props
}: ComponentProps<typeof ScrollView>) {
  const own = useRef<ScrollViewInstance>(null);
  const track = useSheetKeyboardReveal(own);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      scrollEventThrottle={32}
      {...props}
      ref={(node: ScrollViewInstance | null) => {
        own.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) (ref as { current: ScrollViewInstance | null }).current = node;
      }}
      onScroll={(event) => {
        track(event);
        onScroll?.(event);
      }}
    />
  );
}
