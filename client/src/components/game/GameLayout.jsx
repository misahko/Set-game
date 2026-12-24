import { useState, useEffect } from "react";
import PlayerScores from "./PlayerScores";

export default function GameLayout({
  title,
  roomId,
  players = [],
  headerMeta = null,
  metaPlacement = "header",
  onLeave,
  fitViewport = false,
  footer = null,
  mainClassName = "",
  onMainContextMenu,
  children,
}) {
  const [isWideViewport, setIsWideViewport] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(min-width: 700px)").matches
      : true,
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 700px)");
    const onChange = (e) => setIsWideViewport(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const showMetaInHeader = metaPlacement !== "footer" || isWideViewport;
  const showMetaInFooter =
    metaPlacement === "footer" && !isWideViewport && Boolean(roomId || headerMeta);

  return (
    <div
      className={
        fitViewport
          ? "h-[100dvh] max-h-[100dvh] w-full overflow-hidden bg-app-gradient flex flex-col select-none"
          : "min-h-[100dvh] bg-app-gradient flex flex-col"
      }
    >
      <header className="bg-bar backdrop-blur-md border-b border-edge sticky top-0 z-10 shrink-0 pt-[env(safe-area-inset-top)]">
        <div className="max-w-shell mx-auto px-2.5 sm:px-shell-x py-1 flex items-center gap-2 sm:gap-4">
          {(title || (showMetaInHeader && roomId)) && (
            <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
              {title && (
                <span className="font-black text-white text-sm sm:text-base tracking-tight whitespace-nowrap">
                  {title}
                </span>
              )}
              {showMetaInHeader && roomId && (
                <span
                  data-testid="header-room-id"
                  className="font-mono text-xs text-white/35 tracking-wider hidden min-[350px]:inline"
                >
                  {roomId}
                </span>
              )}
            </div>
          )}

          <PlayerScores players={players} className="flex-1 min-w-0" />

          <div className="shrink-0 flex items-center gap-2 sm:gap-3">
            {showMetaInHeader && headerMeta}
            <button
              type="button"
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

      {showMetaInFooter && !footer && (
        <footer
          data-testid="game-layout-meta-footer"
          className="shrink-0 bg-bar backdrop-blur-md border-t border-edge px-shell-x py-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
        >
          <div className="max-w-shell mx-auto flex items-center justify-between gap-4 text-xs">
            {roomId ? (
              <span
                data-testid="footer-room-id"
                className="font-mono text-white/35 tracking-wider"
              >
                {roomId}
              </span>
            ) : (
              <span />
            )}
            {headerMeta}
          </div>
        </footer>
      )}

      {footer && (
        <footer className="fixed bottom-0 left-0 right-0 z-10 bg-bar-solid backdrop-blur-md border-t border-edge pb-[env(safe-area-inset-bottom)]">
          {footer}
        </footer>
      )}
    </div>
  );
}
