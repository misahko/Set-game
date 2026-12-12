export default function ScorePanel({ players, deckSize, onLeave }) {
  return (
    <header className="bg-slate-900/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
        <div className="flex-1 flex items-center gap-4 overflow-x-auto">
          {players.map(
            (p) =>
              p.role !== "spectator" && (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 shrink-0 transition-opacity ${p.online === false ? "opacity-40" : ""}`}
                >
                  <span className="text-white/80 text-sm font-medium whitespace-nowrap">
                    {p.name}
                  </span>
                  <span className="text-indigo-400 font-black text-sm">
                    {p.score}
                  </span>
                  {p.online === false && (
                    <span className="text-white/30 text-xs">↻</span>
                  )}
                </div>
              ),
          )}
        </div>

        <div className="shrink-0 flex items-center gap-3">
          {deckSize > 0 && (
            <span className="text-white/40 text-sm hidden sm:block">
              Колода: {deckSize}
            </span>
          )}
          <button
            onClick={onLeave}
            className="px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white border border-white/10 hover:border-white/30 rounded-lg transition-all"
          >
            Вийти
          </button>
        </div>
      </div>
    </header>
  );
}
