export default function CreateRoomSection({
  game,
  disabled,
  loading,
  onCreate,
}) {
  return (
    <section className="bg-surface-glass backdrop-blur-md border border-edge rounded-panel p-5 sm:p-panel shadow-xl shadow-black/25 flex flex-col gap-4">
      <div className="flex items-start gap-4">
        <div
          className="w-14 h-14 rounded-panel bg-brand/15 border border-brand/30 flex items-center justify-center text-3xl shrink-0"
          aria-hidden
        >
          {game.icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-2">
            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              {game.name}
            </h1>
            <span className="text-xs px-2.5 py-1 rounded-pill bg-surface-elevated border border-edge text-brand-muted font-medium">
              {game.minPlayers}–{game.maxPlayers} гравці
            </span>
          </div>
          {game.description && (
            <p className="text-sm text-white/60 mt-1.5 leading-relaxed">
              {game.description}
            </p>
          )}
        </div>
      </div>

      {/* Desktop / tablet create CTA (on mobile < 700px it is pinned at bottom) */}
      <div className="hidden min-[700px]:block pt-1">
        <button
          type="button"
          onClick={onCreate}
          disabled={disabled || loading}
          className="min-h-[48px] w-full py-3.5 px-6 rounded-control font-bold text-lg tracking-wide bg-gradient-to-r from-brand to-brand-accent text-white shadow-lg shadow-brand/30 hover:from-brand-soft hover:to-violet-500 hover:shadow-brand-soft/40 hover:-translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 active:scale-[0.98] transition-all duration-200 cursor-pointer"
        >
          {loading ? "Створення…" : "Створити кімнату"}
        </button>
      </div>
    </section>
  );
}
