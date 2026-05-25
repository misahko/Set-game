# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

**Frontend** (Bun, from repo root):
```bash
bun dev       # start Vite dev server (port 5173)
bun build     # production build to dist/
bun preview   # preview production build locally
bun lint      # run ESLint
```

**Backend** (Node.js, from `server/`):
```bash
node server.js          # start server (port 3001)
node --watch server.js  # start with hot reload
```

No test framework is configured.

## Architecture

Full-stack multiplayer card game. The frontend is a React 19 + Vite SPA; the backend is a plain Node.js + Express + Socket.io server. They are separate packages — `package.json` at root (bun) and `server/package.json` (npm/node).

**Routing** (`src/App.jsx`):
- `/` → `src/pages/MainMenu.jsx`
- `/room/:roomId` → `src/pages/GameRoom.jsx`

> `src/pages/RoomPage.jsx` is an unused stub — `GameRoom.jsx` is the real game page.

**Socket singleton** (`src/socket.js`): a single `socket.io-client` instance created with `autoConnect: false`. `App.jsx` calls `socket.connect()` on mount. All components import this singleton directly.

**Dev proxy**: Vite proxies `/socket.io` → `http://localhost:3001` (with `ws: true`), so the client connects to the Vite origin in dev — no hardcoded server URL needed. In production, Express serves `dist/` and handles socket traffic on the same port.

**GameRoom state machine** (`src/pages/GameRoom.jsx`): one component handles all phases via a `status` state: `loading → waiting → playing → finished | error`. The lobby (`LobbyView`), game board (`GameView`), and result screen (`GameOverScreen`) are all sub-components in the same file.

**Player name** is persisted in `localStorage` under key `set_player_name`. If absent on `/room/:roomId`, the user is redirected to `/`.

**Server** (`server/server.js`):
- All game state lives in a `rooms` Map — no database.
- Room and user shapes are documented in comments at the top of `server.js`.
- `server/gameLogic.js` exports pure functions: `generateDeck` (81 shuffled cards), `isSet` (validates a 3-card set), `boardHasSet` (scans all C(n,3) combos).
- Stale rooms (no activity for 2 h) are purged every 30 minutes.

**Socket event protocol** (client → server → broadcast):
| Client emits | Server responds to caller | Server broadcasts to room |
|---|---|---|
| `create_room` | `room_joined` | — |
| `join_room` | `room_joined` | `room_updated` |
| `get_rooms` | `rooms_list` | — |
| `start_game` | — | `game_started` |
| `check_set` | `set_invalid` (if wrong/taken) | `board_updated` or `game_over` |
| `leave_room` / disconnect | — | `room_updated` |

**Roles**: `admin` (first player, can start game), `player` (active, max 4), `spectator` (joined after start or when full). Admin role transfers on leave.

## Tech notes

- Package manager at root is **bun**; server uses npm/node directly.
- Tailwind v4: all styles in `src/index.css` via `@import "tailwindcss"` — no `tailwind.config.js`.
- Animations use `framer-motion` (`AnimatePresence`, `motion.div`).
- ESLint configured for `react-hooks` and `react-refresh` only (no TypeScript).
- React StrictMode double-invoke guard: `hasJoinedRef` in `GameRoom` prevents `leave_room` from firing before `room_joined` is confirmed, avoiding spurious evictions during dev.
