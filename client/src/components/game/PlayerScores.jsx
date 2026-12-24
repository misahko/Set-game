export default function PlayerScores({ players = [], className = "" }) {
  const activePlayers = players.filter((p) => p.role !== "spectator");
  const useMobileGrid = activePlayers.length > 2;

  return (
    <div
      data-testid="player-scores"
      className={`${
        useMobileGrid
          ? "grid grid-cols-2 gap-x-2.5 gap-y-0.5 sm:flex sm:items-center sm:gap-4 sm:overflow-x-auto no-scrollbar"
          : "flex items-center gap-3 sm:gap-4 overflow-x-auto no-scrollbar"
      } ${className}`}
    >
      {activePlayers.map((p) => (
        <div
          key={p.id}
          className={`flex items-center gap-1.5 min-w-0 ${
            useMobileGrid ? "sm:shrink-0" : "shrink-0"
          } transition-opacity ${p.online === false ? "opacity-40" : ""}`}
        >
          <span className="text-white/80 text-xs sm:text-sm font-medium leading-tight truncate max-w-[96px] sm:max-w-[140px]">
            {p.name}
          </span>
          <span className="text-brand-soft font-black text-xs sm:text-sm leading-tight tabular-nums shrink-0">
            {p.score ?? 0}
          </span>
          {p.online === false && (
            <span
              className="text-white/30 text-xs leading-none shrink-0"
              aria-label="відключений"
            >
              ↻
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
