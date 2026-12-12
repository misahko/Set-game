import { AnimatePresence, motion } from "framer-motion";
import { SET_SIZE } from "@shared/games/set/index.js";
import Card from "./Card";
import ScorePanel from "./ScorePanel";

function formatTimeLeft(ms) {
  const secs = Math.ceil(ms / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function SetGameView({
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      <ScorePanel players={players} deckSize={deckSize} onLeave={onLeave} />

      <main
        className="max-w-5xl mx-auto px-4 py-6 pb-28 relative"
        onContextMenu={(e) => {
          e.preventDefault();
          onClearSelection();
        }}
      >
        {myRole === "spectator" && (
          <p className="mb-4 text-center text-xs text-white/30 uppercase tracking-widest">
            Режим перегляду
          </p>
        )}

        {/* Result popup */}
        <AnimatePresence>
          {setResult === "correct" && (
            <motion.div
              key="ok"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-green-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-green-500/40 whitespace-nowrap"
            >
              {lastSetBy ? `${lastSetBy.playerName} знайшов(ла) Сет!` : "SET!"}{" "}
              🎉
            </motion.div>
          )}
          {setResult === "incorrect" && (
            <motion.div
              key="no"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-red-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-red-500/40"
            >
              Не Сет ❌
            </motion.div>
          )}
          {roundNotif === "skipped" && (
            <motion.div
              key="skipped"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-amber-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-amber-500/40 whitespace-nowrap"
            >
              Ніхто не вгадав — новий раунд 🔄
            </motion.div>
          )}
          {roundNotif === "cards_added" && (
            <motion.div
              key="cards_added"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-sky-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-sky-500/40 whitespace-nowrap"
            >
              додано 3 карти ⏱️
            </motion.div>
          )}
        </AnimatePresence>

        {/* Card grid */}
        <motion.div
          layout
          className="grid grid-cols-3 sm:grid-cols-4 gap-3"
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
      </main>

      {/* Fixed action bar */}
      {(() => {
        const urgent = actualTimeLeft !== null && actualTimeLeft < 30_000;
        const timerStr =
          actualTimeLeft !== null ? formatTimeLeft(actualTimeLeft) : null;
        return (
          <div className="fixed bottom-0 left-0 right-0 z-10 bg-slate-900/90 backdrop-blur-md border-t border-white/10">
            <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
              {/* Left: room id + timer */}
              <div className="flex items-center gap-4 flex-1">
                <span className="text-white/30 font-mono text-base hidden sm:block">
                  {roomId}
                </span>
                {timerStr && (
                  <span
                    className={`font-mono text-xl font-bold tabular-nums transition-colors ${urgent ? "text-orange-400" : "text-white/60"}`}
                  >
                    ⏱ {timerStr}
                  </span>
                )}
              </div>

              {myRole !== "spectator" && (
                <>
                  <p className="text-white/40 text-sm shrink-0 hidden sm:block">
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
                    whileHover={
                      !isBlocked &&
                      selectedCards.length === SET_SIZE &&
                      !setResult
                        ? { scale: 1.05 }
                        : {}
                    }
                    whileTap={
                      !isBlocked &&
                      selectedCards.length === SET_SIZE &&
                      !setResult
                        ? { scale: 0.95 }
                        : {}
                    }
                    onClick={!isBlocked ? onSetSubmit : undefined}
                    disabled={
                      isBlocked ||
                      selectedCards.length !== SET_SIZE ||
                      !!setResult
                    }
                    className={[
                      "shrink-0 px-4 sm:px-8 py-2.5 rounded-xl font-black text-lg transition-all",
                      isBlocked
                        ? "bg-red-500/15 border border-red-500/30 text-red-400/70 cursor-not-allowed"
                        : "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30 disabled:opacity-25 disabled:cursor-not-allowed",
                    ].join(" ")}
                  >
                    {isBlocked ? "🚫 Заблоковано" : "SET!"}
                  </motion.button>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
