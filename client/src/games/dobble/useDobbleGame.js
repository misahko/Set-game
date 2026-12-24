import { useState, useEffect, useCallback, useRef } from "react";
import { areDobbleIconsLoaded, preloadDobbleIcons } from "./preloadIcons";

export function useDobbleGame({ view, myRole, sendMove, subscribeGameEvents }) {
  const [iconsReady, setIconsReady] = useState(() => areDobbleIconsLoaded());
  const [tickState, setTickState] = useState({ forView: null, elapsed: 0 });
  const [feedback, setFeedback] = useState(null);
  const [flashState, setFlashState] = useState(null);

  const feedbackTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  useEffect(() => {
    if (iconsReady) return;
    let cancelled = false;
    preloadDobbleIcons().then(() => {
      if (!cancelled) setIconsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [iconsReady]);

  // Clock-skew-safe local countdown from server-provided blockedMsLeft
  const baseBlockedMs = view?.blockedMsLeft ?? 0;

  useEffect(() => {
    if (baseBlockedMs <= 0) return;
    const receivedAt = performance.now();
    const id = setInterval(() => {
      const elapsed = performance.now() - receivedAt;
      setTickState({ forView: view, elapsed });
      if (elapsed >= baseBlockedMs) {
        clearInterval(id);
      }
    }, 50);

    return () => clearInterval(id);
  }, [view, baseBlockedMs]);

  useEffect(() => {
    const unsubscribe = subscribeGameEvents({
      onStateUpdated({ event }) {
        if (!event) return;
        if (event.type === "card_claimed") {
          clearTimeout(feedbackTimerRef.current);
          clearTimeout(flashTimerRef.current);
          setFeedback({
            type: "claimed",
            playerName: event.playerName,
            symbolId: event.symbolId,
          });
          setFlashState("claimed");
          flashTimerRef.current = setTimeout(() => setFlashState(null), 450);
          feedbackTimerRef.current = setTimeout(() => setFeedback(null), 1000);
        }
      },

      onMoveRejected({ reason }) {
        if (reason === "wrong_move") {
          clearTimeout(feedbackTimerRef.current);
          clearTimeout(flashTimerRef.current);
          setFeedback({ type: "wrong" });
          setFlashState("wrong");
          flashTimerRef.current = setTimeout(() => setFlashState(null), 450);
          feedbackTimerRef.current = setTimeout(() => setFeedback(null), 900);
          return;
        }
        if (reason === "stale_round") {
          clearTimeout(feedbackTimerRef.current);
          setFeedback({ type: "stale" });
          feedbackTimerRef.current = setTimeout(() => setFeedback(null), 700);
        }
      },
    });

    return () => {
      unsubscribe();
      clearTimeout(feedbackTimerRef.current);
      clearTimeout(flashTimerRef.current);
    };
  }, [subscribeGameEvents]);

  const elapsedMs = tickState.forView === view ? tickState.elapsed : 0;
  const blockedMsLeft = Math.max(0, baseBlockedMs - elapsedMs);
  const isBlocked = blockedMsLeft > 0;

  const centerCard = view?.centerCard ?? null;
  const myCard = view?.myCard ?? null;
  const layoutSeed = view?.layoutSeed ?? 1;
  const remainingCount = view?.remainingCount ?? 0;
  const round = view?.round ?? 1;

  const handleSymbolClick = useCallback(
    (symbolId) => {
      if (
        !iconsReady ||
        myRole === "spectator" ||
        isBlocked ||
        !centerCard ||
        typeof round !== "number"
      ) {
        return;
      }
      sendMove({ round, symbolId });
    },
    [iconsReady, myRole, isBlocked, centerCard, round, sendMove],
  );

  return {
    iconsReady,
    centerCard,
    myCard,
    layoutSeed,
    remainingCount,
    round,
    isBlocked,
    blockedMsLeft,
    feedback,
    flashState,
    handleSymbolClick,
  };
}
