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

  let centerCardSize = "min(calc(100vw - 16px), 45dvh)";
  let myCardSize = "calc(min(calc(100vw - 16px), 45dvh) * 0.62)";

  if (hasMeasured) {
    const centerDiameter = isLandscape
      ? Math.max(
          120,
          Math.floor(
            Math.min((fieldSize.width - 56) / 1.62, fieldSize.height - 40),
          ),
        )
      : Math.max(
          120,
          Math.floor(Math.min(fieldSize.width - 16, fieldSize.height * 0.5)),
        );
    const myDiameter = Math.round(centerDiameter * 0.62);
    centerCardSize = `${centerDiameter}px`;
    myCardSize = `${myDiameter}px`;
  }

  const inlineToast =
    !isBlocked && feedback?.type === "claimed"
      ? {
          key: `claimed-${feedback.symbolId}-${feedback.playerName}`,
          variant: "success",
          message: `⚡ ${feedback.playerName} забрав(ла) карту!`,
        }
      : !isBlocked && feedback?.type === "stale"
        ? {
            key: "stale",
            variant: "warning",
            message: "Хтось встиг раніше!",
          }
        : null;

  return (
    <GameLayout
      title={gameName}
      roomId={roomId}
      players={players}
      fitViewport
      headerMeta={
        <span
          data-testid="dobble-remaining-count"
          className="px-2 py-0.5 rounded-pill bg-surface-elevated border border-edge text-brand-muted text-xs font-semibold whitespace-nowrap tabular-nums"
        >
          Стопка: {remainingCount}
        </span>
      }
      onLeave={onLeave}
    >
      <div
        ref={fieldRef}
        data-testid="dobble-stage"
        data-orientation={isLandscape ? "landscape" : "portrait"}
        style={{
          "--center-card-size": centerCardSize,
          "--my-card-size": myCardSize,
        }}
        className="flex-1 min-h-0 w-full max-w-shell mx-auto flex flex-col justify-between px-2 py-0.5 pb-[max(0.125rem,env(safe-area-inset-bottom))] overflow-hidden"
      >
        {/* Fixed-height feedback / penalty slot (no layout shift) */}
        <div className="shrink-0 h-6 flex items-center justify-center">
          {isBlocked ? (
            <Countdown
              mode="seconds"
              variant="danger"
              ms={blockedMsLeft}
              prefix="🚫 Блок:"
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
            <span className="text-slate-400 text-xs">👁 Режим глядача</span>
          ) : (
            <span className="text-brand-muted/55 text-[11px] truncate">
              Натисни спільний символ на центральній карті
            </span>
          )}
        </div>

        {/* Cards stage: stacked vertically in portrait, side-by-side in landscape */}
        <div
          className={`flex-1 min-h-0 flex items-center justify-evenly ${
            isLandscape ? "flex-row gap-4 sm:gap-8" : "flex-col"
          }`}
        >
          <div className="flex flex-col items-center shrink-0">
            <span className="text-[10px] uppercase tracking-widest text-brand-muted/65 leading-none mb-1">
              Центральна карта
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
                <span className="text-[10px] uppercase tracking-widest text-amber-300/75 leading-none mb-1">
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
              <div className="px-4 py-2 rounded-control bg-surface-glass border border-edge text-white/45 text-xs text-center">
                Ви спостерігаєте за грою · Власної карти немає
              </div>
            )}
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
