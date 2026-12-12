export default function CreateRoomSection({
  games = [],
  selectedGameId,
  onSelectGame,
  disabled,
  loading,
  onCreate,
}) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">Нова гра</h2>

      {games.length > 0 && (
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Вибір гри">
          {games.map((game) => {
            const isSelected = game.id === selectedGameId
            return (
              <button
                key={game.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelectGame?.(game.id)}
                disabled={loading}
                className={[
                  'w-full text-left px-4 py-3 rounded-xl border transition-all duration-200',
                  isSelected
                    ? 'bg-indigo-500/20 border-indigo-400/60 shadow-md shadow-indigo-500/10'
                    : 'bg-white/5 border-white/10 hover:bg-white/10 hover:border-white/20',
                ].join(' ')}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-white font-bold">{game.name}</span>
                  <span className="text-xs text-indigo-300/70">
                    {game.minPlayers}–{game.maxPlayers} гравці
                  </span>
                </div>
                {game.description && (
                  <p className="text-xs text-white/45 mt-1 leading-relaxed">
                    {game.description}
                  </p>
                )}
              </button>
            )
          })}
        </div>
      )}

      <button
        onClick={onCreate}
        disabled={disabled || loading || !selectedGameId}
        className="
          w-full py-4 px-6 rounded-xl font-bold text-lg tracking-wide
          bg-gradient-to-r from-indigo-500 to-violet-500
          text-white shadow-lg shadow-indigo-500/30
          hover:from-indigo-400 hover:to-violet-400 hover:shadow-indigo-400/40 hover:-translate-y-0.5
          disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0
          active:scale-[0.98] transition-all duration-200
        "
      >
        {loading ? 'Створення…' : 'Створити кімнату'}
      </button>
    </div>
  )
}
