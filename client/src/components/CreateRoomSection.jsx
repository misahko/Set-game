export default function CreateRoomSection({
  game,
  disabled,
  loading,
  onCreate,
}) {
  return (
    <section
      data-testid="game-hero-section"
      className="bg-surface-glass backdrop-blur-md border border-edge rounded-panel p-5 sm:p-panel shadow-xl shadow-black/25 flex flex-col items-start text-left gap-3.5"
    >
      {/* Row 1: left-aligned icon + game title, vertically centered */}
      <div
        data-testid="game-hero-title-group"
        className="w-full flex items-center justify-start gap-3.5"
      >
        <div
          data-testid="game-hero-icon"
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-panel bg-brand/15 border border-brand/30 flex items-center justify-center text-2xl sm:text-3xl shrink-0"
          aria-hidden
        >
          {game.icon}
        </div>
        <h1
          data-testid="game-hero-title"
          className="text-3xl sm:text-4xl font-black text-white tracking-tight"
        >
          {game.name}
        </h1>
      </div>

      {/* Row 2: full-width left-aligned description without truncation */}
      {game.description && (
        <p
          data-testid="game-hero-description"
          className="w-full text-left text-sm sm:text-base text-white/65 leading-relaxed"
        >
          {game.description}
        </p>
      )}

      {/* Chips below description, left-aligned */}
      <div
        data-testid="game-hero-chips"
        className="w-full flex items-center justify-start flex-wrap gap-2"
      >
        <span className="text-xs px-3 py-1 rounded-pill bg-surface-elevated border border-edge text-brand-muted font-medium">
          👥 {game.minPlayers}–{game.maxPlayers} гравці
        </span>
        {game.mode && (
          <span className="text-xs px-3 py-1 rounded-pill bg-surface-elevated border border-edge text-white/70 font-medium">
            {game.mode}
          </span>
        )}
      </div>

      {/* Desktop / tablet create CTA (on mobile < 700px it is pinned at bottom) */}
      <div className="hidden min-[700px]:block w-full pt-1">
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
