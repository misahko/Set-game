import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { GameLayout, Countdown, Toast } from "../../components/game";
import DobbleCard from "./DobbleCard";

export default function DobbleGameView({
  gameName = "Dobble",
  roomId,
  players,
  myRole,
  centerCard,
  myCard,
  layoutSeed,
  remainingCount,
  isBlocked,
  blockedMsLeft,
  feedback,
  flashState,
  onSymbolClick,
  onLeave,
}) {
  const isSpectator = myRole === "spectator";
  const fieldRef = useRef(null);
  const [fieldSize, setFieldSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const node = fieldRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const nextWidth = Math.floor(rect.width);
      const nextHeight = Math.floor(rect.height);
      setFieldSize((prev) =>
        prev.width === nextWidth && prev.height === nextHeight
          ? prev
          : { width: nextWidth, height: nextHeight },
      );
    });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const hasMeasured = fieldSize.width > 0 && fieldSize.height > 0;
  const isLandscape = hasMeasured && fieldSize.width > fieldSize.height;
  const isCompactLandscape = isLandscape && fieldSize.height < 460;

  // Container-scaled gap between cards in landscape (~7% of width, 28..76 px)
  const landscapeGapPx = isLandscape
    ? Math.round(Math.min(76, Math.max(28, fieldSize.width * 0.07)))
    : 0;

  let centerCardSize = "min(calc(100vw - 24px), 45dvh)";
  let myCardSize = "calc(min(calc(100vw - 24px), 45dvh) * 0.62)";

  if (hasMeasured) {
    let centerDiameter;
    if (isLandscape) {
      const verticalOverhead = isCompactLandscape ? 53 : 112;
      const horizOverhead = 48 + landscapeGapPx;
      centerDiameter = Math.max(
        120,
        Math.floor(
          Math.min(
            (fieldSize.width - horizOverhead) / 1.62,
            fieldSize.height - verticalOverhead,
          ),
        ),
      );
    } else {
      const portraitOverhead = 108;
      centerDiameter = Math.max(
        120,
        Math.floor(
          Math.min(
            fieldSize.width - 24,
            fieldSize.height * 0.495,
            (fieldSize.height - portraitOverhead) / 1.62,
          ),
        ),
      );
    }

    const myDiameter = Math.round(centerDiameter * 0.62);
    centerCardSize = `${centerDiameter}px`;
    myCardSize = `${myDiameter}px`;
  }

  const inlineToast =
    !isBlocked && feedback?.type === "claimed"
      ? {
          key: `claimed-${feedback.symbolId}-${feedback.playerName}`,
          variant: "success",
          message: `${feedback.playerName} забрав(ла) карту! 🎉`,
        }
      : !isBlocked && feedback?.type === "stale"
        ? {
            key: "stale",
            variant: "warning",
            message: "Хтось встиг раніше!",
          }
        : null;

  const labelGapClass = isCompactLandscape ? "mb-2" : "mb-2.5 sm:mb-3.5";

  return (
    <GameLayout
      title={gameName}
      roomId={roomId}
      players={players}
      fitViewport
      headerMeta={
        <span
          data-testid="dobble-remaining-count"
          className="text-fg-muted text-sm hidden sm:inline whitespace-nowrap tabular-nums"
        >
          Стопка: {remainingCount}
        </span>
      }
      onLeave={onLeave}
    >
      {/* Unpadded stage wrapper so ResizeObserver measures exact available field dimensions */}
      <div
        ref={fieldRef}
        data-testid="dobble-stage"
        data-orientation={isLandscape ? "landscape" : "portrait"}
        style={{
          "--center-card-size": centerCardSize,
          "--my-card-size": myCardSize,
        }}
        className="flex-1 min-h-0 w-full max-w-shell mx-auto flex flex-col overflow-hidden"
      >
        <div
          className={`flex-1 min-h-0 w-full flex flex-col ${
            isCompactLandscape
              ? "px-3 pt-1 pb-[1px]"
              : "px-2.5 sm:px-4 pt-2.5 sm:pt-4 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:pb-4"
          }`}
        >
          {/* Reserved fixed-height toast / penalty / hint slot: clear of header & cards, zero layout shift */}
          <div
            data-testid="dobble-status-slot"
            className={`shrink-0 flex items-center justify-center ${
              isCompactLandscape ? "h-6 mb-1" : "h-7 mb-2 sm:h-8 sm:mb-3"
            }`}
          >
            {isBlocked ? (
              <Countdown
                mode="seconds"
                variant="danger"
                ms={blockedMsLeft}
                prefix="🚫 Заблоковано:"
                testId="dobble-blocked-banner"
              />
            ) : inlineToast ? (
              <Toast
                position="inline"
                toastKey={inlineToast.key}
                variant={inlineToast.variant}
                message={inlineToast.message}
              />
            ) : isSpectator ? (
              <span className="text-xs text-white/30 uppercase tracking-widest">
                Режим перегляду
              </span>
            ) : (
              <span className="text-fg-muted text-xs sm:text-sm truncate">
                Натисни спільний символ на центральній карті
              </span>
            )}
          </div>

          {/* Cards stage: stacked vertically in portrait, side-by-side with scaled gap in landscape */}
          <div
            style={isLandscape ? { gap: `${landscapeGapPx}px` } : undefined}
            className={`flex-1 min-h-0 flex items-center ${
              isLandscape
                ? "flex-row justify-center"
                : "flex-col justify-evenly gap-2.5 sm:gap-3"
            }`}
          >
            <div className="flex flex-col items-center shrink-0">
              <span
                data-testid="dobble-center-label"
                className={`text-xs text-fg-muted uppercase tracking-widest font-medium leading-none ${labelGapClass}`}
              >
                Центральна карта
                <span className="sm:hidden tabular-nums">
                  {" "}
                  · {remainingCount}
                </span>
              </span>
              <motion.div
                animate={
                  flashState === "wrong"
                    ? { x: [0, -8, 8, -5, 5, 0] }
                    : { x: 0 }
                }
                transition={{ duration: 0.35 }}
                className={isBlocked ? "opacity-75 transition-opacity" : ""}
              >
                <DobbleCard
                  testId="dobble-center-card"
                  card={centerCard}
                  layoutSeed={layoutSeed}
                  interactive={!isSpectator}
                  disabled={isBlocked || isSpectator}
                  flashState={flashState}
                  onSymbolClick={onSymbolClick}
                  sizeClassName="w-[var(--center-card-size)] h-[var(--center-card-size)]"
                />
              </motion.div>
            </div>

            <div className="flex flex-col items-center shrink-0">
              {!isSpectator && myCard ? (
                <>
                  <span
                    data-testid="dobble-my-label"
                    className={`text-xs text-fg-muted uppercase tracking-widest font-medium leading-none ${labelGapClass}`}
                  >
                    Твоя карта
                  </span>
                  <DobbleCard
                    testId="dobble-my-card"
                    card={myCard}
                    layoutSeed={layoutSeed}
                    interactive={false}
                    sizeClassName="w-[var(--my-card-size)] h-[var(--my-card-size)]"
                  />
                </>
              ) : (
                <p className="text-fg-muted text-sm text-center">
                  Ви спостерігаєте за грою
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
