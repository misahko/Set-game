# Multiplayer Card Game Platform (SET, Dobble & more)

Real-time multiplayer web platform structured into `client/`, `server/`, and `shared/` around a game-agnostic **Room Core**, pluggable **Game Modules**, a shared **Game UI Shell**, and a registry-driven **`/games/:gameId` hub** (currently hosting **SET** and **Dobble**).

## Project Structure

```text
set-game/
├── client/                         # React 19 + Vite + Tailwind CSS v4 frontend (ESM)
│   ├── public/
│   │   └── dobble-icons/           # 57 SVG symbol assets for Dobble
│   ├── src/
│   │   ├── components/
│   │   │   ├── game/               # Shared game shell (GameLayout, PlayerScores, Countdown, Toast, HowToPlay)
│   │   │   ├── GamesSidebar.jsx    # Responsive nav: sidebar (>=1024px), icon rail (700-1023px), drawer (<700px)
│   │   │   ├── CreateRoomSection.jsx
│   │   │   ├── JoinRoomSection.jsx
│   │   │   ├── OpenRoomsList.jsx
│   │   │   └── PlayerNameInput.jsx
│   │   ├── games/
│   │   │   ├── registry.js         # Client game registry (metadata, icon + React.lazy UI component)
│   │   │   ├── set/                # SET UI module (SetGameScreen, SetGameView, useSetGame, Card)
│   │   │   └── dobble/             # Dobble UI module (DobbleGameScreen, DobbleGameView, useDobbleGame, DobbleCard, preloadIcons)
│   │   ├── pages/
│   │   │   ├── MainMenu.jsx        # /games/:gameId hub page (sidebar + selected game page + filtered rooms)
│   │   │   └── GameRoom.jsx        # /room/:roomId game-agnostic room shell + Lobby + GameOverScreen + Suspense
│   │   ├── utils/
│   │   │   ├── playerId.js         # Secret reconnect token in localStorage
│   │   │   └── storage.js          # Safe try/catch localStorage helpers (player name & last game)
│   │   ├── App.jsx                 # Routes: /, /games/:gameId, /room/:roomId
│   │   └── index.css               # Shared Tailwind v4 @theme design tokens & background utilities
│   ├── vite.config.js
│   ├── eslint.config.js
│   └── package.json
├── server/                         # Node.js + Express + Socket.io backend (CommonJS)
│   ├── abuseProtection.js          # IP resolution, payload validators & sliding-window rate limiters
│   ├── abuseProtection.test.js     # Unit tests for abuse-protection helpers
│   ├── roomCore.js                 # Game-agnostic room core (codes, roles, reconnect, timers, socket routing, limits)
│   ├── roomCore.test.js            # Room Core integration tests (dummy game, minPlayers & abuse protection)
│   ├── server.js                   # Express HTTP + Socket.io entry point
│   ├── .env.example
│   └── package.json
├── shared/                         # Pure game logic with zero DOM/React/network deps (ESM)
│   ├── games/
│   │   ├── registry.js             # Shared/server game registry
│   │   ├── registry.test.js        # Registry tests
│   │   ├── set/                    # SET pure deck, rules, howToPlay, GameModule adapter & tests
│   │   └── dobble/                 # Dobble symbols, PG(2,7) deck, seeded layout, howToPlay, GameModule & tests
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
- **Abuse Protection (`server/abuseProtection.js` + `server/roomCore.js` + `server/server.js`)**:
  - Caps concurrent Socket.io connections per IP (`12`), active rooms globally (`500`) and per IP (`3`), room creation churn per IP (`5 / min`), and total users/spectators per room (`16`).
  - Validates incoming payloads strictly on the server (rejects non-string/control-char/`> 20`-char names, validates room/game IDs, caps reconnect tokens at `128` chars, guards against `null`/non-object payloads, and lowers Socket.io `maxHttpBufferSize` to `16 KB`).
  - Applies per-socket sliding-window rate limits to `game_move` (`8 / s`, silently dropping floods so gameplay UI is never interrupted) and lobby events (`20 / 5 s`), and ignores `X-Forwarded-For` headers unless `TRUST_PROXY=true` is explicitly configured.

## Design Tokens, Shared Game Shell & Menu Navigation

### Design Tokens (`client/src/index.css`)

Shared Tailwind CSS v4 `@theme` tokens define the platform visual language (derived from SET):

- **Fonts**: `--font-sans` (`Inter`), `--font-mono` (`JetBrains Mono`)
- **Surfaces & Borders**: `--color-bg-base`, `--color-bg-mid`, `--color-surface-glass`, `--color-surface-elevated`, `--color-bar`, `--color-bar-solid`, `--color-edge`, `--color-edge-strong`, plus `.bg-app-gradient`
- **Brand & Semantic Status**: `--color-brand`, `--color-brand-strong`, `--color-brand-accent`, `--color-brand-soft`, `--color-brand-muted`, `--color-success`, `--color-danger`, `--color-warning`, `--color-urgent`, `--color-info`
- **Radii & Spacing**: `--radius-panel`, `--radius-card`, `--radius-control`, `--radius-chip`, `--radius-pill`, `--spacing-shell-x`, `--spacing-shell-y`, `--spacing-panel`, `--container-shell`

### Shared Game Shell (`client/src/components/game/`)

The shell is completely game-agnostic (no `if (gameId === ...)` checks). Every game screen plugs its own playing field and state into these reusable components:

- **`GameLayout`** — unified screen chrome: sticky header (game `title`, `roomId`, `PlayerScores`, optional `headerMeta` counter, `"Вийти"` button), `<main>` playing field (`fitViewport` for non-scrolling single-screen boards or default scrollable layout), and optional fixed `footer` action bar.
- **`PlayerScores`** — active player list (excluding spectators) with scores and offline indicators (`↻`).
- **`Countdown`** — timer display supporting `mode="clock"` (`⏱ m:ss` with `urgentBelowMs`) and `mode="seconds"` (`2.4 с` penalty pill).
- **`Toast`** — `framer-motion` status/result notification (`floating` spring pill or `inline` badge, honoring `prefers-reduced-motion`).
- **`HowToPlay`** — reusable `"Як грати"` rules list used in both the `/games/:gameId` page and the room lobby.

### Responsive Menu & Routes (`/games/:gameId`)

- `/` redirects to the last visited game (saved in `localStorage` with `try/catch`) or the first game in `CLIENT_GAME_LIST`.
- `/games/:gameId` renders the selected game page (icon, name, description, player count, `HowToPlay`, `"Створити кімнату"`, cross-game `"Вхід за кодом"`, and open rooms filtered to that `gameId`). Unknown `gameId` values redirect to the first registered game.
- `GamesSidebar` adapts automatically across breakpoints:
  - `>= 1024 px`: full left sidebar (`~230 px`) with logo, scrollable games list (icon, name, open-room count), and player name input.
  - `700–1023 px`: narrow icon rail with counters and `title` tooltips.
  - `< 700 px`: top header with `☰` (`44×44 px`) + current game title, accessible slide-out drawer (`role="dialog"`, `aria-modal`, focus trap, Esc / backdrop / swipe-left close, `prefers-reduced-motion`), and bottom-pinned `"Створити кімнату"` bar with `dvh` and `safe-area` support.

## Adding a New Game

Adding a new game requires **zero changes to Room Core, the game shell, or menu code**:

1. **Pure Rules Module (`shared/games/<gameId>/`)**:
   - Implement the `GameModule` contract (`id`, `name`, `description`, `minPlayers`, `maxPlayers`, `howToPlay`, `init`, `applyMove`, `getView`, `getTimerDeadline`, `onTimeout`, `onPlayersChanged`, `isOver`, `getScores`, `getResults`).
   - Add one entry in `shared/games/registry.js`.

2. **Client Screen (`client/src/games/<gameId>/`)**:
   - Render your board inside `GameLayout` using `Countdown` and `Toast` as needed:

```jsx
import { GameLayout, Countdown, Toast } from "../../components/game";

export default function MyGameScreen({
  gameName,
  roomId,
  players,
  myRole,
  view,
  sendMove,
  subscribeGameEvents,
  onLeave,
}) {
  return (
    <GameLayout
      title={gameName}
      roomId={roomId}
      players={players}
      headerMeta={<span>Раунд: {view?.round ?? 1}</span>}
      onLeave={onLeave}
      // fitViewport={true} // enable for single-screen non-scrolling games
      // footer={...}       // optional fixed bottom action bar
    >
      <Toast position="floating" toastKey="info" variant="success" message={null} />
      {/* Game-specific playing field */}
    </GameLayout>
  );
}
```

3. **Register on Client (`client/src/games/registry.js`)**:
   - Add one entry with `icon` and lazy `Component` — the game automatically appears in the sidebar/rail/drawer, gets its own `/games/<gameId>` route, open-room counter, rules block, and room creation flow:

```js
[myGameModule.id]: {
  id: myGameModule.id,
  name: myGameModule.name,
  icon: "🧩",
  description: myGameModule.description,
  minPlayers: myGameModule.minPlayers,
  maxPlayers: myGameModule.maxPlayers,
  howToPlay: myGameModule.howToPlay,
  Component: lazy(() => import("./my-game/MyGameScreen.jsx")),
},
```

## Socket.io Protocol

### Client → Server

| Event | Payload | Description |
|---|---|---|
| `create_room` | `{ gameId: string, playerName: string, playerId?: string }` | Creates a waiting room for `gameId` (unknown `gameId` emits `error`). `playerId` is a private reconnect token. |
| `join_room` | `{ roomId: string, playerName: string, playerId?: string }` | Joins a room of any game by code (or restores an offline session matching `playerId`). |
| `get_rooms` | *(none)* | Requests list of open waiting rooms. |
| `start_game` | *(none)* | Admin starts the game when active online players `>= minPlayers`. |
| `game_move` | `Record<string, unknown>` | Submits a game-specific move (SET: `{ cardIds }`, Dobble: `{ round, symbolId }`). |
| `leave_room` | *(none)* | Leaves the room explicitly (immediate eviction). |

### Server → Client

| Event | Target | Payload | Description |
|---|---|---|---|
| `rooms_list` | Caller | `Array<{ id, gameId, gameName, playerCount, maxPlayers, adminName }>` | Open waiting rooms (used by client for per-game counters & filtering). |
| `room_joined` | Caller | `{ selfId: string, role: PlayerRole, room: RoomSnapshot }` | Confirms join/reconnect with caller's public `selfId` and personalized `room.view`. |
| `room_updated` | Room | `{ adminId: string, users: PublicRoomUser[] }` | Updated room roster/online status/admin (public IDs only). |
| `game_started` | Each online user | `{ room: RoomSnapshot }` | Game started with personalized `room.view` (never exposes hidden deck). |
| `game_state_updated` | Each online user | `{ users: PublicRoomUser[], view: TView, event: PublicGameEvent \| null }` | Personalized state update + public room-wide transition event. |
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

# 3. Start the backend server (port 3001) — in a separate terminal
bun run dev:server
```

The Vite dev server proxies `/socket.io` requests to `http://localhost:3001`, so both processes run independently during development.

## Testing & Linting

```bash
# Run all unit tests (shared/) and Room Core integration tests (server/)
bun run test

# Lint frontend code
bun run lint

# Build production client bundle
bun run build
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
| `TRUST_PROXY` | `false` | Set to `true` **only** behind a trusted reverse proxy (e.g. nginx) so per-IP limits read `X-Forwarded-For` |
| `MAX_WS_BUFFER_BYTES` | `16384` (16 KB) | Maximum Socket.io message payload size |
| `MAX_CONNECTIONS_PER_IP` | `12` | Max concurrent WebSocket connections per client IP |
| `MAX_ROOMS` | `500` | Max concurrent active rooms in memory across the server |
| `MAX_ROOMS_PER_IP` | `3` | Max concurrent active rooms created by a single IP |
| `MAX_USERS_PER_ROOM` | `16` | Max total users (players + spectators) per room |
| `MAX_PLAYER_NAME_LENGTH` | `20` | Max allowed `playerName` length on the server |
| `ROOM_CREATE_LIMIT_MAX` / `ROOM_CREATE_LIMIT_WINDOW_MS` | `5` / `60000` | Max rooms created per IP within the sliding window |
| `MOVE_RATE_LIMIT_MAX` / `MOVE_RATE_LIMIT_WINDOW_MS` | `8` / `1000` | Max `game_move` events per socket within the sliding window |
| `LOBBY_RATE_LIMIT_MAX` / `LOBBY_RATE_LIMIT_WINDOW_MS` | `20` / `5000` | Max lobby events (`create_room`, `join_room`, `get_rooms`, `start_game`) per socket within the window |

### Reverse Proxy (nginx example)

When deploying behind nginx, pass `X-Forwarded-For` and start the server with `TRUST_PROXY=true` so per-IP connection and room limits apply per visitor instead of sharing `127.0.0.1`:

```nginx
location / {
    proxy_pass         http://localhost:3001;
    proxy_http_version 1.1;
    proxy_set_header   Upgrade $http_upgrade;
    proxy_set_header   Connection "upgrade";
    proxy_set_header   Host $host;
    proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
}
```

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite 8, React Router v7, Tailwind CSS v4, Framer Motion v12, Socket.io-client
- **Backend (`server/`)**: Node.js (`^20.19.0 || >=22.12.0`, CommonJS), Express 4, Socket.io 4 — in-memory room store
- **Shared (`shared/`)**: Pure ESM JavaScript modules, tested with Node's built-in `node:test`
