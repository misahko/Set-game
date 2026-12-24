export default function PlayerScores({ players = [], className = "" }) {
  const activePlayers = players.filter((p) => p.role !== "spectator");

  return (
    <div
      className={`flex items-center gap-2.5 sm:gap-4 overflow-x-auto no-scrollbar ${className}`}
    >
      {activePlayers.map((p) => (
        <div
          key={p.id}
          className={`flex items-center gap-1.5 shrink-0 transition-opacity ${
            p.online === false ? "opacity-40" : ""
          }`}
        >
          <span className="text-white/85 text-xs sm:text-sm font-medium whitespace-nowrap max-w-[96px] sm:max-w-[140px] truncate">
            {p.name}
          </span>
          <span className="text-brand-soft font-black text-xs sm:text-sm tabular-nums">
            {p.score ?? 0}
          </span>
          {p.online === false && (
            <span className="text-white/35 text-xs" aria-label="відключений">
              ↻
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
