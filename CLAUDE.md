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
bun run test         # run shared unit tests + server roomCore integration tests (node --test)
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
npm test                # run roomCore.test.js
```

**Shared rules & module tests** (`node:test`, from `shared/`):
```bash
npm test      # node --test
```

## Architecture

Full-stack multiplayer game platform split into three top-level directories:
- `client/`: React 19 + Vite SPA (ESM, Bun).
- `server/`: Node.js + Express + Socket.io server (CommonJS; loads ESM game modules from `../shared/games/registry.js` via native `require(esm)`).
- `shared/`: Pure ESM game rules & `GameModule` adapters with zero DOM/React/network dependencies and `node:test` unit tests.

**Routing** (`client/src/App.jsx`):
- `/` → `client/src/pages/MainMenu.jsx` (game selector from `client/src/games/registry.js`, room create/join, open rooms list)
- `/room/:roomId` → `client/src/pages/GameRoom.jsx` (game-agnostic room shell + `<Suspense>` lazy game screen)

**Dual Game Registries** (adding a new game = new folders in `shared/games/<id>/` and `client/src/games/<id>/` + one entry in each registry, zero changes to Room Core):
- Shared/server registry: `shared/games/registry.js` (`GAME_MODULES`, `getGameModule`, `listGames`).
- Client registry: `client/src/games/registry.js` (`CLIENT_GAMES` with `React.lazy` screen components, `CLIENT_GAME_LIST`, `getClientGame`).

**SET game module**:
- Rules & contract adapter: `shared/games/set/` (`gameLogic.js`, `rules.js`, `howToPlay.js`, `module.js`, `rules.test.js`, `module.test.js`, `index.js`).
- Client UI: `client/src/games/set/` (`SetGameScreen.jsx`, `SetGameView.jsx`, `useSetGame.js`, `Card.jsx`, `ScorePanel.jsx`).

**Room Core (`server/roomCore.js`)**:
- Game-agnostic room store (`rooms` Map), public room-scoped player IDs (`p_...`) separate from secret client reconnect tokens (`playerId`), roles (`admin`, `player`, `spectator`), admin reassignment, 60 s reconnect window, single per-room timer via `getTimerDeadline` / `onTimeout`, stale-room cleanup (`STALE_ROOM_TTL_MS = 1 h`).
- Every state transition (`init`, `applyMove` accepted or rejected, `onTimeout`, `onPlayersChanged`) runs through `commitGameTransition` (save state → sync scores → check `isOver` → reschedule timer).
- `getView(state, viewer, ctx)` is computed per connected socket; public `event` objects never contain private data.
- `minPlayers`: `start_game` requires `>= minPlayers` online active players; temporary `disconnect` keeps the game playing during the reconnect window; `evictUser` (`leave_room` or reconnect timeout) ends the game if remaining non-spectators `< minPlayers`.

**Socket singleton** (`client/src/socket.js`): a single `socket.io-client` instance with `autoConnect: false`. `App.jsx` connects on mount. Game UI screens do not import `socket` directly — `GameRoom.jsx` passes `view`, `sendMove`, and `subscribeGameEvents` as props.

**Generalized Socket.io event protocol**:
| Client emits | Server responds to caller | Server emits to room / online users |
|---|---|---|
| `create_room` (`{ gameId, playerName, playerId }`) | `room_joined` (or `error`) | — |
| `join_room` (`{ roomId, playerName, playerId }`) | `room_joined` (or `error`) | `room_updated` |
| `get_rooms` | `rooms_list` | — |
| `start_game` | — | `game_started` (personalized `view`) |
| `game_move` (`Record<string, unknown>`) | `game_move_rejected` (if rejected) | `game_state_updated` (personalized `view` + public `event`) or `game_over` |
| `leave_room` / disconnect | — | `room_updated`, optional `game_state_updated` / `game_over` |

## Tech notes

- Package manager for `client/` is **bun**; `server/` and `shared/` use npm/node directly (`node ^20.19.0 || >=22.12.0`).
- Tailwind v4: all styles in `client/src/index.css` via `@import "tailwindcss"` — no `tailwind.config.js`.
- Animations use `framer-motion` (`AnimatePresence`, `motion.div`).
- ESLint configured in `client/eslint.config.js` for `react-hooks` (v7) and `react-refresh` only (no TypeScript).
- React StrictMode double-invoke guard: `hasJoinedRef` in `GameRoom` prevents `leave_room` from firing before `room_joined` is confirmed.
