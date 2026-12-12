import { useState, useEffect, useCallback, useRef } from "react";
import { SET_SIZE } from "@shared/games/set/index.js";

export function useSetGame({ socket, myRole, setPlayers }) {
  const [boardCards, setBoardCards] = useState([]);
  const [deckSize, setDeckSize] = useState(0);
  const [selectedCards, setSelectedCards] = useState([]);
  const [setResult, setSetResult] = useState(null); // null|'correct'|'incorrect'
  const [lastSetBy, setLastSetBy] = useState(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [roundNotif, setRoundNotif] = useState(null); // null|'skipped'|'cards_added'
  const [roundTimerEndsAt, setRoundTimerEndsAt] = useState(null);
  const [actualTimeLeft, setTimeLeft] = useState(null);

  const checkingRef = useRef(false);
  const blockTimerRef = useRef(null);

  useEffect(() => {
    // Якщо таймера немає — просто виходимо. БЕЗ setTimeLeft(null)!
    if (!roundTimerEndsAt) return;

    const tick = () => setTimeLeft(Math.max(0, roundTimerEndsAt - Date.now()));

    tick();
    const id = setInterval(tick, 500);

    return () => clearInterval(id);
  }, [roundTimerEndsAt]);

  const applySetRoom = useCallback((room) => {
    setBoardCards(room.board ?? []);
    setDeckSize(room.deckSize ?? 0);
    if (room.roundTimerEndsAt) setRoundTimerEndsAt(room.roundTimerEndsAt);
  }, []);

  const handleSetRoomJoined = useCallback(
    (room, socketId) => {
      setIsBlocked((room.blockedPlayerIds ?? []).includes(socketId));
      applySetRoom(room);
    },
    [applySetRoom],
  );

  const handleSetGameStarted = useCallback(
    (room) => {
      setIsBlocked(false);
      applySetRoom(room);
    },
    [applySetRoom],
  );

  useEffect(() => {
    function onBoardUpdated({
      board,
      users,
      deckSize: ds,
      lastSet,
      roundTimerEndsAt: rte,
    }) {
      clearTimeout(blockTimerRef.current);
      setBoardCards(board);
      setPlayers(users);
      setDeckSize(ds);
      setLastSetBy(lastSet ?? null);
      setSetResult("correct");
      setIsBlocked(false);
      setRoundNotif(null);
      if (rte) setRoundTimerEndsAt(rte);
      checkingRef.current = false;
      setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
        setLastSetBy(null);
      }, 900);
    }

    function onSetInvalid() {
      // Only fires for 'taken' (card grabbed by another player simultaneously)
      setSetResult("incorrect");
      checkingRef.current = false;
      setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
      }, 700);
    }

    function onSetBlocked() {
      checkingRef.current = false;
      setSetResult("incorrect");
      blockTimerRef.current = setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
        setIsBlocked(true);
      }, 700);
    }

    function onCardsAdded({ board, deckSize: ds, roundTimerEndsAt: rte }) {
      clearTimeout(blockTimerRef.current);
      setIsBlocked(false);
      setBoardCards(board);
      setDeckSize(ds);
      setSelectedCards([]);
      setSetResult(null);
      setRoundNotif("cards_added");
      if (rte) setRoundTimerEndsAt(rte);
      setTimeout(() => setRoundNotif(null), 2500);
    }

    function onRoundSkipped({ room }) {
      clearTimeout(blockTimerRef.current);
      setIsBlocked(false);
      setBoardCards(room.board ?? []);
      setDeckSize(room.deckSize ?? 0);
      setPlayers(room.users);
      setSelectedCards([]);
      setSetResult(null);
      setRoundNotif("skipped");
      if (room.roundTimerEndsAt) setRoundTimerEndsAt(room.roundTimerEndsAt);
      setTimeout(() => setRoundNotif(null), 1800);
    }

    socket.on("board_updated", onBoardUpdated);
    socket.on("set_invalid", onSetInvalid);
    socket.on("set_blocked", onSetBlocked);
    socket.on("cards_added", onCardsAdded);
    socket.on("round_skipped", onRoundSkipped);

    return () => {
      socket.off("board_updated", onBoardUpdated);
      socket.off("set_invalid", onSetInvalid);
      socket.off("set_blocked", onSetBlocked);
      socket.off("cards_added", onCardsAdded);
      socket.off("round_skipped", onRoundSkipped);
    };
  }, [socket, setPlayers]);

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
    socket.emit("check_set", { cardIds: selectedCards });
  }, [socket, selectedCards, isBlocked, setResult]);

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
    handleSetRoomJoined,
    handleSetGameStarted,
    handleCardClick,
    handleSetSubmit,
    handleClearSelection,
  };
}
