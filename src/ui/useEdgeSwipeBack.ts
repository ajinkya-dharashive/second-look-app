import { useEffect, useRef, useState } from "react";
import { PanResponder, Platform } from "react-native";
import { completesBackSwipe, startsBackSwipe } from "./edgeSwipe";

/**
 * iPhone's swipe-from-the-left-edge to go back. The app switches screens itself instead of using a native
 * navigator, so iOS has no gesture to offer; this adds one. Spread the result onto the root view.
 * `onBack` is read at the end of each swipe, so it always sees the current screen. No-op off iOS.
 */
export function useEdgeSwipeBack(onBack: () => void, enabled: boolean) {
  const latest = useRef({ onBack, enabled });
  useEffect(() => {
    latest.current = { onBack, enabled };
  });

  // The handlers only read `latest` when a touch happens, never while rendering.
  /* eslint-disable react-hooks/refs */
  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (e, g) =>
        Platform.OS === "ios" &&
        latest.current.enabled &&
        startsBackSwipe(g.x0, g.dx, g.dy),
      onPanResponderRelease: (_e, g) => {
        if (latest.current.enabled && completesBackSwipe(g.x0, g.dx, g.dy))
          latest.current.onBack();
      },
    }),
  );
  /* eslint-enable react-hooks/refs */
  return responder.panHandlers;
}
