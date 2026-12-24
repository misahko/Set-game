import { motion } from "framer-motion";
import DobbleCard from "./DobbleCard";

export default function DobbleGameView({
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
  const activePlayers = players.filter((p) => p.role !== "spectator");

  return (
    <div className="h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex flex-col justify-between px-2.5 py-1.5 sm:py-3 select-none">
      {/* Compact top bar: room info + scores */}
      <header className="shrink-0 w-full max-w-lg mx-auto flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold text-white/80 tracking-wider">
              {roomId}
            </span>
            <span
              data-testid="dobble-remaining-count"
              className="px-2 py-0.5 rounded-full bg-white/10 border border-white/10 text-indigo-200 font-semibold"
            >
              Стопка: {remainingCount}
            </span>
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white transition-colors"
          >
            ← Вийти
          </button>
        </div>

        <div className="flex items-center justify-center flex-wrap gap-1.5">
          {activePlayers.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs border ${
                p.online === false
                  ? "bg-white/5 border-white/10 text-white/35"
                  : "bg-indigo-500/15 border-indigo-400/30 text-white"
              }`}
            >
              <span className="max-w-[78px] truncate font-medium">
                {p.name}
              </span>
              <span className="font-black text-amber-300">{p.score ?? 0}</span>
            </div>
          ))}
        </div>
      </header>

      {/* Fixed-height feedback / penalty slot (no layout shift) */}
      <div className="shrink-0 h-6 flex items-center justify-center">
        {isBlocked ? (
          <div
            data-testid="dobble-blocked-banner"
            className="px-3 py-0.5 rounded-full bg-red-500/25 border border-red-400/50 text-red-200 text-xs font-bold"
          >
            🚫 Блок: {(blockedMsLeft / 1000).toFixed(1)} с
          </div>
        ) : feedback?.type === "claimed" ? (
          <div className="px-3 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold truncate max-w-[340px]">
            ⚡ {feedback.playerName} забрав(ла) карту!
          </div>
        ) : feedback?.type === "stale" ? (
          <div className="text-amber-300/80 text-xs">
            Хтось встиг раніше!
          </div>
        ) : isSpectator ? (
          <div className="text-slate-400 text-xs">👁 Режим глядача</div>
        ) : (
          <div className="text-indigo-200/50 text-[11px] truncate">
            Натисни спільний символ на центральній карті
          </div>
        )}
      </div>

      {/* Cards stack: central card (larger, top) + own card (smaller, bottom) */}
      <main className="flex-1 min-h-0 flex flex-col items-center justify-evenly py-0.5">
        <div className="flex flex-col items-center">
          <span className="text-[10px] uppercase tracking-widest text-indigo-300/60 leading-none mb-1">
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
              sizeClassName="w-[288px] h-[288px] sm:w-[336px] sm:h-[336px]"
            />
          </motion.div>
        </div>

        <div className="flex flex-col items-center">
          {!isSpectator && myCard ? (
            <>
              <span className="text-[10px] uppercase tracking-widest text-amber-300/70 leading-none mb-1">
                Твоя карта
              </span>
              <DobbleCard
                testId="dobble-my-card"
                card={myCard}
                layoutSeed={layoutSeed}
                interactive={false}
                sizeClassName="w-[180px] h-[180px] sm:w-[224px] sm:h-[224px]"
              />
            </>
          ) : (
            <div className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-white/40 text-xs text-center">
              Ви спостерігаєте за грою · Власної карти немає
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
