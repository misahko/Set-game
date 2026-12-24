import SetGameView from "./SetGameView";
import { useSetGame } from "./useSetGame";

export default function SetGameScreen({
  gameName = "SET",
  roomId,
  players,
  myRole,
  view,
  sendMove,
  subscribeGameEvents,
  onLeave,
}) {
  const {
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
  } = useSetGame({ view, myRole, sendMove, subscribeGameEvents });

  return (
    <SetGameView
      gameName={gameName}
      roomId={roomId}
      players={players}
      boardCards={boardCards}
      deckSize={deckSize}
      actualTimeLeft={displayTimeLeft}
      selectedCards={selectedCards}
      setResult={setResult}
      lastSetBy={lastSetBy}
      roundNotif={roundNotif}
      myRole={myRole}
      isBlocked={isBlocked}
      onCardClick={handleCardClick}
      onSetSubmit={handleSetSubmit}
      onLeave={onLeave}
      onClearSelection={handleClearSelection}
    />
  );
}
