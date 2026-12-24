import DobbleGameView from "./DobbleGameView";
import { preloadDobbleIcons } from "./preloadIcons";
import { useDobbleGame } from "./useDobbleGame";

// Start loading all 57 SVG icons as soon as the Dobble chunk is imported
preloadDobbleIcons();

export default function DobbleGameScreen({
  gameName = "Dobble",
  roomId,
  players,
  myRole,
  view,
  sendMove,
  subscribeGameEvents,
  onLeave,
}) {
  const {
    iconsReady,
    centerCard,
    myCard,
    layoutSeed,
    remainingCount,
    isBlocked,
    blockedMsLeft,
    feedback,
    flashState,
    handleSymbolClick,
  } = useDobbleGame({ view, myRole, sendMove, subscribeGameEvents });

  if (!iconsReady || !centerCard) {
    return (
      <div className="h-[100dvh] bg-app-gradient flex items-center justify-center">
        <div className="text-center">
          <div className="flex justify-center gap-1.5 mb-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 rounded-pill bg-brand-soft animate-bounce"
                style={{ animationDelay: `${i * 150}ms` }}
              />
            ))}
          </div>
          <p className="text-white/50 text-sm">Завантаження символів…</p>
        </div>
      </div>
    );
  }

  return (
    <DobbleGameView
      gameName={gameName}
      roomId={roomId}
      players={players}
      myRole={myRole}
      centerCard={centerCard}
      myCard={myCard}
      layoutSeed={layoutSeed}
      remainingCount={remainingCount}
      isBlocked={isBlocked}
      blockedMsLeft={blockedMsLeft}
      feedback={feedback}
      flashState={flashState}
      onSymbolClick={handleSymbolClick}
      onLeave={onLeave}
    />
  );
}
