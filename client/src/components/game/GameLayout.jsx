import PlayerScores from "./PlayerScores";

export default function GameLayout({
  title,
  roomId,
  players = [],
  headerMeta = null,
  onLeave,
  fitViewport = false,
  footer = null,
  mainClassName = "",
  onMainContextMenu,
  children,
}) {
  return (
    <div
      className={
        fitViewport
          ? "h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-app-gradient flex flex-col select-none"
          : "min-h-[100dvh] bg-app-gradient flex flex-col"
      }
    >
      <header className="bg-bar backdrop-blur-md border-b border-edge sticky top-0 z-10 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="max-w-shell mx-auto px-2.5 sm:px-shell-x py-1 flex items-center gap-2.5 sm:gap-4">
          {(title || roomId) && (
            <div
              data-testid="header-title-block"
              className="shrink-0 flex flex-col justify-center"
            >
              {title && (
                <span
                  data-testid="header-game-title"
                  className="font-black text-white text-sm sm:text-base leading-tight tracking-tight whitespace-nowrap"
                >
                  {title}
                </span>
              )}
              {roomId && (
                <span
                  data-testid="header-room-id"
                  className="font-mono text-[11px] sm:text-xs text-fg-muted leading-tight tracking-wider"
                >
                  {roomId}
                </span>
              )}
            </div>
          )}

          <PlayerScores players={players} className="flex-1 min-w-0" />

          <div className="shrink-0 flex items-center gap-2 sm:gap-3">
            {headerMeta}
            <button
              type="button"
              data-testid="header-leave-btn"
              onClick={onLeave}
              className="min-h-[44px] px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white border border-edge hover:border-edge-strong rounded-chip transition-all cursor-pointer"
            >
              Вийти
            </button>
          </div>
        </div>
      </header>

      <main
        onContextMenu={onMainContextMenu}
        className={
          fitViewport
            ? `flex-1 min-h-0 w-full flex flex-col ${mainClassName}`
            : `flex-1 w-full max-w-shell mx-auto px-shell-x py-6 ${
                footer ? "pb-28" : ""
              } relative ${mainClassName}`
        }
      >
        {children}
      </main>

      {footer && (
        <footer className="fixed bottom-0 left-0 right-0 z-10 bg-bar-solid backdrop-blur-md border-t border-edge pb-[env(safe-area-inset-bottom)]">
          {footer}
        </footer>
      )}
    </div>
  );
}
