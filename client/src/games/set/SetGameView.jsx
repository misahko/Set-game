import { AnimatePresence, motion } from "framer-motion";
import { SET_SIZE } from "@shared/games/set/index.js";
import { GameLayout, Countdown, Toast } from "../../components/game";
import Card from "./Card";

export default function SetGameView({
  gameName = "SET",
  roomId,
  players,
  boardCards,
  deckSize,
  actualTimeLeft,
  selectedCards,
  setResult,
  lastSetBy,
  roundNotif,
  myRole,
  isBlocked,
  onCardClick,
  onSetSubmit,
  onLeave,
  onClearSelection,
}) {
  const isInteractive = myRole !== "spectator" && !isBlocked && !setResult;

  const activeToast =
    setResult === "correct"
      ? {
          key: "ok",
          variant: "success",
          message: `${
            lastSetBy ? `${lastSetBy.playerName} знайшов(ла) Сет!` : "SET!"
          } 🎉`,
        }
      : setResult === "incorrect"
        ? {
            key: "no",
            variant: "danger",
            message: "Не Сет ❌",
          }
        : roundNotif === "skipped"
          ? {
              key: "skipped",
              variant: "warning",
              message: "Ніхто не вгадав — новий раунд 🔄",
            }
          : roundNotif === "cards_added"
            ? {
                key: "cards_added",
                variant: "info",
                message: "додано 3 карти ⏱️",
              }
            : null;

  const footer = (
    <div
      data-testid="set-footer-bar"
      className="max-w-shell mx-auto px-shell-x py-3 flex items-center gap-4"
    >
      <div className="flex items-center gap-4 flex-1">
        <Countdown
          mode="clock"
          ms={actualTimeLeft}
          urgentBelowMs={30_000}
          testId="set-round-timer"
          className="shrink-0"
        />
      </div>

      {myRole !== "spectator" && (
        <>
          <p className="text-fg-muted text-sm shrink-0 hidden sm:block">
            {isBlocked
              ? "Чекай на наступний раунд"
              : setResult === "correct"
                ? null
                : selectedCards.length === SET_SIZE
                  ? "ПКМ — скинути вибір"
                  : selectedCards.length > 0
                    ? `Вибрано: ${selectedCards.length} / ${SET_SIZE}`
                    : `Вибери ${SET_SIZE} картки`}
          </p>
          <motion.button
            type="button"
            data-testid="set-submit-btn"
            whileHover={
              !isBlocked && selectedCards.length === SET_SIZE && !setResult
                ? { scale: 1.05 }
                : {}
            }
            whileTap={
              !isBlocked && selectedCards.length === SET_SIZE && !setResult
                ? { scale: 0.95 }
                : {}
            }
            onClick={!isBlocked ? onSetSubmit : undefined}
            disabled={
              isBlocked || selectedCards.length !== SET_SIZE || !!setResult
            }
            className={[
              "shrink-0 min-h-[44px] px-4 sm:px-8 py-2.5 rounded-control font-black text-lg whitespace-nowrap flex items-center justify-center gap-1.5 transition-all cursor-pointer",
              isBlocked
                ? "bg-danger/15 border border-danger/30 text-red-400/70 cursor-not-allowed"
                : "bg-gradient-to-r from-brand-strong to-brand-accent hover:from-brand hover:to-violet-500 text-white shadow-lg shadow-brand/30 disabled:opacity-25 disabled:cursor-not-allowed",
            ].join(" ")}
          >
            {isBlocked ? (
              <>
                <span aria-hidden>🚫</span>
                <span
                  data-testid="set-blocked-short"
                  className="min-[380px]:hidden"
                >
                  Блок
                </span>
                <span
                  data-testid="set-blocked-full"
                  className="hidden min-[380px]:inline"
                >
                  Заблоковано
                </span>
              </>
            ) : (
              "SET!"
            )}
          </motion.button>
        </>
      )}
    </div>
  );

  return (
    <GameLayout
      title={gameName}
      roomId={roomId}
      players={players}
      headerMeta={
        deckSize > 0 ? (
          <span
            data-testid="set-deck-count"
            className="text-fg-muted text-sm hidden sm:inline whitespace-nowrap tabular-nums"
          >
            Колода: {deckSize}
          </span>
        ) : null
      }
      onLeave={onLeave}
      onMainContextMenu={(e) => {
        e.preventDefault();
        onClearSelection();
      }}
      footer={footer}
    >
      {myRole === "spectator" && (
        <p className="mb-4 text-center text-xs text-white/30 uppercase tracking-widest">
          Режим перегляду
        </p>
      )}

      <Toast
        position="floating"
        toastKey={activeToast?.key}
        variant={activeToast?.variant}
        message={activeToast?.message}
      />

      {/* Card grid */}
      <motion.div
        layout
        className="max-w-[45rem] mx-auto grid grid-cols-3 sm:grid-cols-4 gap-3"
        style={{ perspective: "1200px" }}
      >
        {/* popLayout removes exiting cards from the grid flow immediately,
            keeping the row count stable while exit animations play. */}
        <AnimatePresence mode="popLayout">
          {boardCards.map((card, i) => {
            const isSelected = selectedCards.includes(card.id);
            const isCorrect = isSelected && setResult === "correct";
            const isIncorrect = isSelected && setResult === "incorrect";

            return (
              <motion.div
                key={card.id}
                layout
                initial={{ opacity: 0, rotateX: -80, scale: 0.82, y: 16 }}
                animate={{
                  opacity: 1,
                  rotateX: 0,
                  y: 0,
                  scale: isCorrect ? 1.1 : isSelected ? 1.06 : 1,
                  filter: isCorrect
                    ? "drop-shadow(0 0 12px rgb(74 222 128 / 0.9))"
                    : "drop-shadow(0 0 0px transparent)",
                  x: isIncorrect ? [0, -9, 9, -6, 6, -3, 3, 0] : 0,
                }}
                exit={{
                  opacity: 0,
                  scale: 0.6,
                  y: -18,
                  transition: { duration: 0.22 },
                }}
                transition={{
                  rotateX: {
                    type: "spring",
                    stiffness: 310,
                    damping: 24,
                    delay: i * 0.04,
                  },
                  y: {
                    type: "spring",
                    stiffness: 310,
                    damping: 24,
                    delay: i * 0.04,
                  },
                  opacity: { duration: 0.25, delay: i * 0.04 },
                  scale: { type: "spring", stiffness: 320, damping: 22 },
                  filter: { duration: 0.2 },
                  x: { duration: 0.38 },
                }}
              >
                <Card
                  {...card}
                  isSelected={isSelected}
                  isClickable={isInteractive}
                  onClick={() => onCardClick(card.id)}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>
    </GameLayout>
  );
}
