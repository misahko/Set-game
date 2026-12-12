# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

**From repo root** (delegates to `client/`, `server/`, `shared/`):
```bash
bun run dev:client   # start Vite dev server in client/ (port 5173)
bun run dev:server   # start Node server with --watch in server/ (port 3001)
bun run start:server # start Node server in server/
bun run build        # production build to client/dist/
bun run preview      # preview production build locally
bun run lint         # run ESLint in client/
bun run test         # run pure rule unit tests in shared/ (node --test)
```

**Frontend** (Bun, from `client/`):
```bash
bun dev       # start Vite dev server (port 5173)
bun run build # production build to client/dist/
bun preview   # preview production build locally
bun run lint  # run ESLint
```

**Backend** (Node.js `^20.19.0 || >=22.12.0`, CommonJS, from `server/`):
```bash
node server.js          # start server (port 3001)
node --watch server.js  # start with hot reload
```

**Shared rules tests** (`node:test`, from `shared/`):
```bash
npm test      # node --test
```

## Architecture

Full-stack multiplayer card game split into three top-level directories:
- `client/`: React 19 + Vite SPA (ESM, Bun).
- `server/`: Node.js + Express + Socket.io server (CommonJS, npm/node; loads ESM rules from `../shared/games/set/index.js` via native `require(esm)`).
- `shared/`: Pure ESM game rules with zero DOM/React/network dependencies and `node:test` unit tests.

**Routing** (`client/src/App.jsx`):
- `/` → `client/src/pages/MainMenu.jsx`
- `/room/:roomId` → `client/src/pages/GameRoom.jsx`

> `client/src/pages/RoomPage.jsx` is an unused stub — `GameRoom.jsx` is the real game page.

**SET game module**:
- Rules: `shared/games/set/` (`gameLogic.js`, `rules.js`, `rules.test.js`, `index.js`).
- Client UI & state hook: `client/src/games/set/` (`Card.jsx`, `ScorePanel.jsx`, `SetGameView.jsx`, `useSetGame.js`, `howToPlay.js`).

**Socket singleton** (`client/src/socket.js`): a single `socket.io-client` instance created with `autoConnect: false`. `App.jsx` calls `socket.connect()` on mount. All components import this singleton directly.

**Dev proxy**: `client/vite.config.js` proxies `/socket.io` → `http://localhost:3001` (with `ws: true`) and defines `@shared` alias to `../shared`. In production, Express serves `client/dist/` and handles socket traffic on the same port.

**GameRoom state machine** (`client/src/pages/GameRoom.jsx`): manages room lifecycle (`loading → waiting → playing → finished | error`) with `LobbyView`, `GameOverScreen`, and delegates the `playing` phase and SET gameplay events to `useSetGame` and `SetGameView` from `client/src/games/set/`.

**Player name** is persisted in `localStorage` under key `set_player_name`. If absent on `/room/:roomId`, the user is redirected to `/`.

**Server** (`server/server.js`):
- All game state lives in a `rooms` Map — no database.
- Room and user shapes are documented in comments at the top of `server.js`.
- Pure SET rules (`generateDeck`, `dealInitialBoard`, `evaluateSetClaim`, `dealTimerCards`, `rankPlayersByScore`, etc.) live in `shared/games/set/`.
- Stale rooms are purged every 30 minutes.

**Socket event protocol** (client → server → broadcast):
| Client emits | Server responds to caller | Server broadcasts to room |
|---|---|---|
| `create_room` | `room_joined` | — |
| `join_room` | `room_joined` | `room_updated` |
| `get_rooms` | `rooms_list` | — |
| `start_game` | — | `game_started` |
| `check_set` | `set_invalid` / `set_blocked` | `board_updated` / `round_skipped` / `game_over` |
| `leave_room` / disconnect | — | `room_updated` |

**Roles**: `admin` (first player, can start game), `player` (active, max 4), `spectator` (joined after start or when full). Admin role transfers on leave/disconnect.

## Tech notes

- Package manager for `client/` is **bun**; `server/` and `shared/` use npm/node directly (`node ^20.19.0 || >=22.12.0`).
- Tailwind v4: all styles in `client/src/index.css` via `@import "tailwindcss"` — no `tailwind.config.js`.
- Animations use `framer-motion` (`AnimatePresence`, `motion.div`).
- ESLint configured in `client/eslint.config.js` for `react-hooks` and `react-refresh` only (no TypeScript).
- React StrictMode double-invoke guard: `hasJoinedRef` in `GameRoom` prevents `leave_room` from firing before `room_joined` is confirmed, avoiding spurious evictions during dev.
