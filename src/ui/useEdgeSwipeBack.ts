import { useEffect, useRef, useState } from "react";
import { PanResponder, Platform } from "react-native";
import { edgeSwipeTracker } from "./edgeSwipe";

/**
 * iPhone's swipe-from-the-left-edge to go back. The app switches screens itself instead of using a native
 * navigator, so iOS has no gesture to offer; this adds one. Spread the result onto the root view.
 * `onBack` is read at the end of each swipe, so it always sees the current screen. No-op off iOS.
 *
 * It listens in the capture phase, so it sees the touch before any scroll view or button inside the screen, and
 * it remembers where the touch really began, because the gesture state only reports where it was claimed.
 */
export function useEdgeSwipeBack(onBack: () => void, enabled: boolean) {
  const latest = useRef({ onBack, enabled });
  useEffect(() => {
    latest.current = { onBack, enabled };
  });

  // The handlers only read `latest` when a touch happens, never while rendering.
  /* eslint-disable react-hooks/refs */
  const [responder] = useState(() => {
    const touch = edgeSwipeTracker();
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (e) => {
        touch.begin(e.nativeEvent.pageX, e.nativeEvent.pageY);
        return false; // only noting where it began; the screen's own controls still get the touch
      },
      onMoveShouldSetPanResponderCapture: (_e, g) =>
        Platform.OS === "ios" && latest.current.enabled && touch.starts(g.moveX, g.moveY),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_e, g) => {
        if (latest.current.enabled && touch.completes(g.moveX, g.moveY)) latest.current.onBack();
      },
    });
  });
  /* eslint-enable react-hooks/refs */
  return responder.panHandlers;
}
