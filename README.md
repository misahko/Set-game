# SET — Multiplayer Card Game Platform

Real-time multiplayer web platform structured into `client/`, `server/`, and `shared/` around a game-agnostic **Room Core** and pluggable **Game Modules** (currently hosting **SET**).

## Project Structure

```text
set-game/
├── client/                         # React 19 + Vite frontend (ESM)
│   ├── public/
│   ├── src/
│   │   ├── components/             # Shared lobby/menu UI (PlayerNameInput, Create/JoinRoom, OpenRoomsList)
│   │   ├── games/
│   │   │   ├── registry.js         # Client game registry (metadata + React.lazy UI components)
│   │   │   └── set/                # SET UI module (SetGameScreen, SetGameView, useSetGame, Card, ScorePanel)
│   │   ├── pages/                  # MainMenu, GameRoom (game-agnostic room shell + Suspense)
│   │   └── utils/                  # playerId helper (secret reconnect token in localStorage)
│   ├── index.html
│   ├── vite.config.js
│   ├── eslint.config.js
│   └── package.json
├── server/                         # Node.js + Express + Socket.io backend (CommonJS)
│   ├── roomCore.js                 # Game-agnostic room core (codes, roles, reconnect, timers, socket routing)
│   ├── roomCore.test.js            # Room Core integration tests (dummy game without SET + minPlayers cases)
│   ├── server.js                   # Express HTTP + Socket.io entry point
│   ├── .env.example
│   └── package.json
├── shared/                         # Pure game logic with zero DOM/React/network deps (ESM)
│   ├── games/
│   │   ├── registry.js             # Shared/server game registry
│   │   └── set/
│   │       ├── gameLogic.js        # Deck creation, Fisher-Yates shuffle, isSet, boardHasSet
│   │       ├── rules.js            # Pure dealing, scoring, blocking, timer & game-over rules
│   │       ├── howToPlay.js        # SET lobby instructions
│   │       ├── module.js           # SET adapter implementing the GameModule contract
│   │       ├── rules.test.js       # SET rule unit tests
│   │       ├── module.test.js      # SET module & registry unit tests
│   │       └── index.js
│   └── package.json
└── package.json                    # Convenience root scripts
```

## Architecture: Room Core & Game Module Contract

- **Room Core (`server/roomCore.js` + `client/src/pages/GameRoom.jsx`)**:
  - Manages room codes, roles (`admin`, `player`, `spectator`), admin transfer, 60-second reconnect window, stale-room cleanup, Socket.io transport, and a single room timer.
  - Knows **nothing** about cards, decks, or game-specific rules.
  - Assigns each room member a server-generated public ID (`p_...`) for `users`, `view`, `event`, and `results`. The client's `playerId` (stored in `localStorage`) is treated strictly as a secret reconnect token and is never broadcast to other players.
  - After **every** state transition (`init`, `applyMove` — both `accepted` and `rejected`, `onTimeout`, and `onPlayersChanged`), Room Core persists the new state, syncs player scores, checks `isOver(state)`, and reschedules the timer from `getTimerDeadline(state)`.
  - Calls `getView(state, viewer, ctx)` separately per connected socket so games with private hands/cards never leak hidden state.
- **Game Module (`shared/games/<id>/`)**:
  - Pure functions with injected `now`: `init`, `applyMove`, `getView`, `getTimerDeadline`, `onTimeout`, `onPlayersChanged`, `isOver`, `getScores`, `getResults`, plus metadata (`id`, `name`, `description`, `minPlayers`, `maxPlayers`, `howToPlay`).
  - Move payloads are opaque to Room Core: modules that need round-checked simultaneous moves (e.g. Dobble) include and validate `move.round` inside `applyMove`; SET inspects only `move.cardIds`.
  - Broadcast `event` objects in `game_state_updated` are shared with everyone in the room and must never include private data.

### Adding a New Game

Because the platform uses two registries (`shared` stays React-free for the Node.js CommonJS server, while `client` registers `React.lazy` UI components), adding a new game requires **zero changes to Room Core**:

1. Create `shared/games/<gameId>/` implementing the pure `GameModule` contract and add one entry in `shared/games/registry.js`.
2. Create `client/src/games/<gameId>/` exporting the game screen component and add one lazy entry in `client/src/games/registry.js`.

## Socket.io Protocol

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `create_room` | `{ gameId: string, playerName: string, playerId?: string }` | Creates a waiting room for `gameId` (unknown `gameId` emits `error`). `playerId` is a private reconnect token. |
| `join_room` | `{ roomId: string, playerName: string, playerId?: string }` | Joins a room (or restores an offline session matching `playerId`). |
| `get_rooms` | *(none)* | Requests list of open waiting rooms. |
| `start_game` | *(none)* | Admin starts the game when active online players `>= minPlayers`. |
| `game_move` | `Record<string, unknown>` | Submits a game-specific move (for SET: `{ cardIds: [number, number, number] }`). |
| `leave_room` | *(none)* | Leaves the room explicitly (immediate eviction). |

### Server → Client

| Event | Target | Payload | Description |
|---|---|---|---|
| `rooms_list` | Caller | `Array<{ id, gameId, gameName, playerCount, maxPlayers, adminName }>` | Open waiting rooms. |
| `room_joined` | Caller | `{ selfId: string, role: PlayerRole, room: RoomSnapshot }` | Confirms join/reconnect with caller's public `selfId` and personalized `room.view`. |
| `room_updated` | Room | `{ adminId: string, users: PublicRoomUser[] }` | Updated room roster/online status/admin (public IDs only). |
| `game_started` | Each online user | `{ room: RoomSnapshot }` | Game started with personalized `room.view` (never exposes hidden deck). |
| `game_state_updated` | Each online user | `{ users: PublicRoomUser[], view: TView, event: PublicGameEvent \| null }` | Personalized state update + public room-wide transition event (e.g. `set_found`, `cards_added`, `round_skipped`). |
| `game_move_rejected` | Caller | `{ reason: string, view: TView }` | Move rejected (`taken`, `wrong_move`, `stale_round`, etc.) with caller's updated `view`. |
| `game_over` | Room | `{ gameId: string, results: Array<{ id, name, score, rank }> }` | Final ranked leaderboard (active players only, no spectators). |
| `error` | Caller | `{ message: string }` | Validation or room lookup error. |

Where `RoomSnapshot = { id, gameId, gameName, status, adminId, minPlayers, maxPlayers, users, view }` and `PublicRoomUser = { id, name, role, score, online }`.

## Requirements

- **Node.js**: `^20.19.0 || >=22.12.0` (required for native CommonJS `require()` of ESM modules in `shared/` and built-in `node:test`)
- **Bun**: used for frontend dependencies and Vite scripts in `client/`

## Development

```bash
# 1. Install dependencies
cd client && bun install && cd ..
cd server && npm install && cd ..

# 2. Start the frontend dev server (port 5173)
bun run dev:client
# or: cd client && bun dev

# 3. Start the backend server (port 3001) — in a separate terminal
bun run dev:server
# or: cd server && npm run dev
```

The Vite dev server proxies `/socket.io` requests to `http://localhost:3001`, so both processes run independently during development.

## Testing & Linting

```bash
# Run all unit tests (shared/) and Room Core integration tests (server/)
bun run test

# Lint frontend code
bun run lint
```

## Production Deployment

> **Important:** `server/roomCore.js` loads game modules from `../shared/games/registry.js`, and `server/server.js` serves the built frontend from `../client/dist`. Make sure `server/`, `shared/`, and `client/dist/` are deployed together keeping this relative directory layout.

```bash
# 1. Install dependencies
cd client && bun install && cd ..
cd server && npm install --omit=dev && cd ..

# 2. Build the frontend (outputs to client/dist/)
bun run build

# 3. Start the server (serves client/dist/ + handles Socket.io on a single port)
NODE_ENV=production PORT=3001 node server/server.js
```

### Environment Variables (server)

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3001` | Port the server listens on |
| `NODE_ENV` | *(unset = development)* | Set to `production` to serve static files |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin in dev mode only |
| `ROUND_TIMEOUT_MS` | `180000` (3 min) | Optional override for SET round inactivity timer |

### Reverse Proxy (nginx example)

```nginx
location / {
    proxy_pass         http://localhost:3001;
    proxy_http_version 1.1;
    proxy_set_header   Upgrade $http_upgrade;
    proxy_set_header   Connection "upgrade";
    proxy_set_header   Host $host;
}
```

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite 8, React Router v7, Tailwind CSS v4, Framer Motion v12, Socket.io-client
- **Backend (`server/`)**: Node.js (`^20.19.0 || >=22.12.0`, CommonJS), Express 4, Socket.io 4 — in-memory room store
- **Shared (`shared/`)**: Pure ESM JavaScript modules, tested with Node's built-in `node:test`
