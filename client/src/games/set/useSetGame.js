import { useState, useEffect, useCallback, useRef } from "react";
import { SET_SIZE } from "@shared/games/set/index.js";

export function useSetGame({ view, myRole, sendMove, subscribeGameEvents }) {
  const [selectedCards, setSelectedCards] = useState([]);
  const [setResult, setSetResult] = useState(null); // null|'correct'|'incorrect'
  const [lastSetBy, setLastSetBy] = useState(null);
  const [roundNotif, setRoundNotif] = useState(null); // null|'skipped'|'cards_added'
  const [actualTimeLeft, setTimeLeft] = useState(null);

  const checkingRef = useRef(false);
  const blockTimerRef = useRef(null);
  const successTimerRef = useRef(null);

  const boardCards = view?.board ?? [];
  const deckSize = view?.deckSize ?? 0;
  const roundTimerEndsAt = view?.roundTimerEndsAt ?? null;
  const isBlocked = Boolean(view?.isBlocked) && setResult !== "incorrect";

  useEffect(() => {
    // Якщо таймера немає — просто виходимо. БЕЗ setTimeLeft(null)!
    if (!roundTimerEndsAt) return;

    const tick = () => setTimeLeft(Math.max(0, roundTimerEndsAt - Date.now()));

    tick();
    const id = setInterval(tick, 500);

    return () => clearInterval(id);
  }, [roundTimerEndsAt]);

  useEffect(() => {
    return subscribeGameEvents({
      onStateUpdated({ view: nextView, event }) {
        if (!event) return;

        if (event.type === "set_found") {
          const remainingIds = new Set(
            (nextView?.board ?? []).map((card) => card.id),
          );
          clearTimeout(blockTimerRef.current);
          clearTimeout(successTimerRef.current);
          setSelectedCards((prev) =>
            prev.filter((id) => remainingIds.has(id)),
          );
          setLastSetBy({
            playerId: event.playerId,
            playerName: event.playerName,
          });
          setSetResult("correct");
          setRoundNotif(null);
          checkingRef.current = false;
          successTimerRef.current = setTimeout(() => {
            setSetResult(null);
            setLastSetBy(null);
          }, 900);
          return;
        }

        if (event.type === "cards_added") {
          clearTimeout(blockTimerRef.current);
          clearTimeout(successTimerRef.current);
          setSelectedCards([]);
          setSetResult(null);
          setRoundNotif("cards_added");
          setTimeout(() => setRoundNotif(null), 2500);
          return;
        }

        if (event.type === "round_skipped") {
          clearTimeout(blockTimerRef.current);
          clearTimeout(successTimerRef.current);
          setSelectedCards([]);
          setSetResult(null);
          setRoundNotif("skipped");
          setTimeout(() => setRoundNotif(null), 1800);
        }
      },

      onMoveRejected({ reason }) {
        checkingRef.current = false;
        if (reason === "wrong_move" || reason === "taken" || reason === "stale_round") {
          clearTimeout(successTimerRef.current);
          setSetResult("incorrect");
          clearTimeout(blockTimerRef.current);
          blockTimerRef.current = setTimeout(() => {
            setSelectedCards([]);
            setSetResult(null);
          }, 700);
        }
      },
    });
  }, [subscribeGameEvents]);

  const handleCardClick = useCallback(
    (cardId) => {
      if (isBlocked || myRole === "spectator" || setResult) return;
      setSelectedCards((prev) => {
        if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
        if (prev.length >= SET_SIZE) return prev;
        return [...prev, cardId];
      });
    },
    [isBlocked, myRole, setResult],
  );

  const handleSetSubmit = useCallback(() => {
    if (
      selectedCards.length !== SET_SIZE ||
      checkingRef.current ||
      isBlocked ||
      setResult
    )
      return;
    checkingRef.current = true;
    sendMove({ cardIds: selectedCards });
  }, [sendMove, selectedCards, isBlocked, setResult]);

  const handleClearSelection = useCallback(() => {
    if (setResult || isBlocked || selectedCards.length === 0) return;
    setSelectedCards([]);
  }, [setResult, isBlocked, selectedCards.length]);

  const displayTimeLeft = roundTimerEndsAt ? actualTimeLeft : null;

  return {
    boardCards,
    deckSize,
    selectedCards,
    setResult,
    lastSetBy,
    roundNotif,
    isBlocked,
    displayTimeLeft,
    handleCardClick,
    handleSetSubmit,
    handleClearSelection,
  };
}
