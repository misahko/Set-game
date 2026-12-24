import { useState, useEffect, useRef, useCallback } from "react";
import { Link } from "react-router-dom";
import PlayerNameInput from "./PlayerNameInput";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function GameCountBadge({ count, active }) {
  return (
    <span
      data-testid="game-room-count"
      className={`min-w-[22px] h-[22px] px-1.5 rounded-pill text-xs font-bold tabular-nums inline-flex items-center justify-center shrink-0 ${
        count > 0
          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/35"
          : active
            ? "bg-brand/25 text-brand-muted border border-brand/35"
            : "bg-surface-elevated text-white/45 border border-edge"
      }`}
    >
      {count}
    </span>
  );
}

function BrandLogo({ compact = false }) {
  return (
    <div
      className={`flex items-center gap-2.5 ${compact ? "justify-center" : ""}`}
    >
      <span
        className="w-9 h-9 rounded-control bg-gradient-to-br from-brand to-brand-accent flex items-center justify-center text-lg shadow-md shadow-brand/30 shrink-0"
        aria-hidden
      >
        🎲
      </span>
      {!compact && (
        <div className="min-w-0">
          <p className="font-black text-white text-sm leading-tight truncate">
            Ігрова зала
          </p>
          <p className="text-[10px] text-brand-muted/60 uppercase tracking-widest leading-tight">
            Multiplayer
          </p>
        </div>
      )}
    </div>
  );
}

function FullNavList({ games, currentGameId, roomCounts, onSelect, testPrefix }) {
  return (
    <nav
      aria-label="Список ігор"
      data-testid={`${testPrefix}-games-nav`}
      className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2 flex flex-col gap-1"
    >
      {games.map((g) => {
        const active = g.id === currentGameId;
        const count = roomCounts[g.id] ?? 0;
        return (
          <Link
            key={g.id}
            to={`/games/${g.id}`}
            aria-current={active ? "page" : undefined}
            data-testid={`${testPrefix}-game-${g.id}`}
            onClick={onSelect}
            className={`min-h-[44px] px-3 py-2 rounded-control flex items-center gap-2.5 transition-colors border ${
              active
                ? "bg-brand/20 border-brand-soft/50 text-white shadow-sm shadow-brand/15"
                : "bg-transparent border-transparent text-white/70 hover:bg-surface-glass hover:text-white"
            }`}
          >
            <span className="text-xl leading-none shrink-0" aria-hidden>
              {g.icon}
            </span>
            <span className="flex-1 text-sm font-semibold truncate">
              {g.name}
            </span>
            <GameCountBadge count={count} active={active} />
          </Link>
        );
      })}
    </nav>
  );
}

export default function GamesSidebar({
  games,
  currentGame,
  roomCounts,
  playerName,
  onNameChange,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const menuBtnRef = useRef(null);
  const drawerRef = useRef(null);
  const swipeStartRef = useRef(null);

  const closeDrawer = useCallback((restoreFocus = true) => {
    setDrawerOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        menuBtnRef.current?.focus();
      });
    }
  }, []);

  // Automatically close mobile drawer if viewport expands >= 700px
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 700px)");
    const handleChange = (e) => {
      if (e.matches) setDrawerOpen(false);
    };
    mq.addEventListener("change", handleChange);
    return () => mq.removeEventListener("change", handleChange);
  }, []);

  // Lock background scroll, move focus inside drawer, trap Tab focus, handle Esc
  useEffect(() => {
    if (!drawerOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const rafId = requestAnimationFrame(() => {
      const container = drawerRef.current;
      if (!container) return;
      const focusables = container.querySelectorAll(FOCUSABLE_SELECTOR);
      const activeItem = container.querySelector('[aria-current="page"]');
      (activeItem ?? focusables[0])?.focus();
    });

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeDrawer(true);
        return;
      }

      if (e.key !== "Tab") return;
      const container = drawerRef.current;
      if (!container) return;

      const focusables = [...container.querySelectorAll(FOCUSABLE_SELECTOR)];
      if (focusables.length === 0) return;

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;

      if (!container.contains(active)) {
        e.preventDefault();
        first.focus();
        return;
      }

      if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen, closeDrawer]);

  function startSwipe(x, y) {
    swipeStartRef.current = { x, y };
  }

  function endSwipe(x, y) {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (dx < -45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      closeDrawer(true);
    }
  }

  function handleTouchStart(e) {
    const t = e.touches?.[0];
    if (t) startSwipe(t.clientX, t.clientY);
  }

  function handleTouchEnd(e) {
    const t = e.changedTouches?.[0];
    if (t) endSwipe(t.clientX, t.clientY);
  }

  function handlePointerDown(e) {
    if (e.pointerType === "touch") return;
    startSwipe(e.clientX, e.clientY);
  }

  function handlePointerUp(e) {
    if (e.pointerType === "touch") return;
    endSwipe(e.clientX, e.clientY);
  }

  function handleDrawerGameSelect() {
    closeDrawer(true);
  }

  return (
    <>
      {/* Desktop sidebar (>= 1024px) */}
      <aside
        data-testid="desktop-sidebar"
        className="hidden lg:flex lg:w-[230px] shrink-0 flex-col h-[100dvh] sticky top-0 bg-bar backdrop-blur-md border-r border-edge"
      >
        <div className="px-4 py-4 border-b border-edge shrink-0">
          <BrandLogo />
        </div>

        <FullNavList
          games={games}
          currentGameId={currentGame.id}
          roomCounts={roomCounts}
          testPrefix="sidebar"
        />

        <div className="p-3 border-t border-edge shrink-0">
          <PlayerNameInput
            id="sidebar-player-name"
            value={playerName}
            onChange={onNameChange}
            compact
          />
        </div>
      </aside>

      {/* Tablet narrow icon rail (700px - 1023px) */}
      <aside
        data-testid="tablet-rail"
        className="hidden min-[700px]:flex lg:hidden w-[76px] shrink-0 flex-col items-center h-[100dvh] sticky top-0 bg-bar backdrop-blur-md border-r border-edge"
      >
        <div className="py-4 border-b border-edge w-full flex justify-center shrink-0">
          <BrandLogo compact />
        </div>

        <nav
          aria-label="Список ігор"
          data-testid="rail-games-nav"
          className="flex-1 min-h-0 overflow-y-auto py-3 px-2 w-full flex flex-col items-center gap-2"
        >
          {games.map((g) => {
            const active = g.id === currentGame.id;
            const count = roomCounts[g.id] ?? 0;
            return (
              <Link
                key={g.id}
                to={`/games/${g.id}`}
                title={`${g.name} (${count})`}
                aria-label={g.name}
                aria-current={active ? "page" : undefined}
                data-testid={`rail-game-${g.id}`}
                className={`relative min-w-[48px] min-h-[48px] w-12 h-12 rounded-control flex items-center justify-center border transition-colors ${
                  active
                    ? "bg-brand/25 border-brand-soft/60 text-white shadow-sm shadow-brand/20"
                    : "bg-surface-glass border-edge text-white/75 hover:bg-surface-elevated"
                }`}
              >
                <span className="text-2xl leading-none" aria-hidden>
                  {g.icon}
                </span>
                <span
                  className={`absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-pill text-[11px] font-bold tabular-nums flex items-center justify-center border ${
                    count > 0
                      ? "bg-emerald-600 text-white border-emerald-400/60"
                      : "bg-bg-base text-white/70 border-edge-strong"
                  }`}
                >
                  {count}
                </span>
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Mobile top bar (< 700px) */}
      <header
        data-testid="mobile-menu-header"
        className="min-[700px]:hidden sticky top-0 z-30 bg-bar backdrop-blur-md border-b border-edge pt-[env(safe-area-inset-top)]"
      >
        <div className="px-3 py-1.5 flex items-center gap-2.5">
          <button
            ref={menuBtnRef}
            type="button"
            data-testid="mobile-menu-button"
            aria-label="Відкрити меню ігор"
            aria-expanded={drawerOpen}
            aria-controls="mobile-games-drawer"
            onClick={() => setDrawerOpen(true)}
            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-chip bg-surface-glass hover:bg-surface-elevated border border-edge text-white text-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            ☰
          </button>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-xl leading-none shrink-0" aria-hidden>
              {currentGame.icon}
            </span>
            <span className="font-black text-white text-lg truncate">
              {currentGame.name}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile slide-out drawer (< 700px) */}
      <div
        className={`min-[700px]:hidden fixed inset-0 z-40 ${
          drawerOpen
            ? "visible"
            : "invisible pointer-events-none transition-[visibility] delay-200 duration-0 motion-reduce:delay-0"
        }`}
        aria-hidden={!drawerOpen}
      >
        {/* Backdrop */}
        <div
          data-testid="mobile-drawer-backdrop"
          onClick={() => closeDrawer(true)}
          className={`fixed inset-0 bg-black/65 transition-opacity duration-200 motion-reduce:transition-none ${
            drawerOpen ? "opacity-100" : "opacity-0"
          }`}
        />

        {/* Drawer panel */}
        <div
          id="mobile-games-drawer"
          ref={drawerRef}
          role="dialog"
          aria-modal={drawerOpen ? "true" : undefined}
          aria-label="Меню ігор"
          data-testid="mobile-drawer"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className={`fixed top-0 left-0 bottom-0 z-50 w-[80vw] max-w-[320px] h-[100dvh] bg-bg-base border-r border-edge shadow-2xl flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] transition-transform duration-200 ease-out motion-reduce:transition-none ${
            drawerOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="px-4 py-3 border-b border-edge flex items-center justify-between gap-2 shrink-0">
            <BrandLogo />
            <button
              type="button"
              onClick={() => closeDrawer(true)}
              aria-label="Закрити меню"
              data-testid="mobile-drawer-close"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-chip bg-surface-glass hover:bg-surface-elevated border border-edge text-white/70 hover:text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>

          <FullNavList
            games={games}
            currentGameId={currentGame.id}
            roomCounts={roomCounts}
            onSelect={handleDrawerGameSelect}
            testPrefix="drawer"
          />

          <div className="p-3.5 border-t border-edge shrink-0">
            <PlayerNameInput
              id="drawer-player-name"
              value={playerName}
              onChange={onNameChange}
              compact
            />
          </div>
        </div>
      </div>
    </>
  );
}
