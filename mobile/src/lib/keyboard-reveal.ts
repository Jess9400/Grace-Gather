import { useCallback, useEffect, useRef, type RefObject } from "react";
import {
  Keyboard,
  Platform,
  TextInput,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from "react-native";
import { useFocusEffect } from "expo-router";

// Room kept above the keyboard under a focused field: enough to see the
// button below it (Send, Save, Start a discussion), not just the caret.
const BELOW = 110;
// Never push the field's own top closer than this to the top of what shows.
const ABOVE = 24;

// When the iPhone keyboard has opened, scroll `scroll` just enough that the
// focused field, and the button under it, sit above the keyboard. Only a
// scroll area that actually contains the field moves (a sheet's field never
// scrolls the page behind the sheet), and nothing moves if the field already
// shows: no jump, no extra scrolling.
function reveal(
  scroll: RefObject<ScrollViewInstance | null>,
  offset: { current: number },
  event: KeyboardEvent,
) {
  const input = TextInput.State.currentlyFocusedInput();
  const view = scroll.current;
  const content = view?.getInnerViewRef?.();
  if (!input || !view || !content) return;
  const keyboardTop = event.endCoordinates.screenY;
  // Where the field sits inside this scroll area's content. Fails (and does
  // nothing) when the field lives somewhere else, such as a pop-up sheet.
  input.measureLayout(
    content,
    (_x, fieldTop, _width, fieldHeight) => {
      view.measureInWindow((_vx, viewTop, _vw, viewHeight) => {
        const shown = Math.min(viewTop + viewHeight, keyboardTop) - viewTop;
        if (shown <= 0) return;
        const from = offset.current;
        let to = from;
        const wantBottom = fieldTop + fieldHeight + BELOW;
        if (wantBottom > from + shown) to = wantBottom - shown;
        // A tall field (a long note) keeps its first line in view.
        to = Math.min(to, Math.max(0, fieldTop - ABOVE));
        if (to > from + 2) view.scrollTo({ y: to, animated: true });
      });
    },
    () => {},
  );
}

function useOffset() {
  const offset = useRef(0);
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    [],
  );
  return { offset, onScroll };
}

// On iPhone, when the keyboard opens over a page, scroll that page so the
// focused field and the button under it stay in view. Only the screen being
// shown reacts. Returns the page's onScroll handler (it tracks the offset).
export function useKeyboardReveal(
  scroll: RefObject<ScrollViewInstance | null>,
  enabled = true,
): (event: NativeSyntheticEvent<NativeScrollEvent>) => void {
  const { offset, onScroll } = useOffset();
  useFocusEffect(
    useCallback(() => {
      if (!enabled || Platform.OS !== "ios") return;
      const sub = Keyboard.addListener("keyboardDidShow", (event) =>
        reveal(scroll, offset, event),
      );
      return () => sub.remove();
    }, [enabled, scroll, offset]),
  );
  return onScroll;
}

// The same for a pop-up sheet's scroll area, while the sheet is open.
export function useSheetKeyboardReveal(
  scroll: RefObject<ScrollViewInstance | null>,
): (event: NativeSyntheticEvent<NativeScrollEvent>) => void {
  const { offset, onScroll } = useOffset();
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    const sub = Keyboard.addListener("keyboardDidShow", (event) =>
      reveal(scroll, offset, event),
    );
    return () => sub.remove();
  }, [scroll, offset]);
  return onScroll;
}
