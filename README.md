# SET — Multiplayer Card Game

Real-time multiplayer implementation of the SET card game, structured into `client/`, `server/`, and `shared/` packages to support adding more multiplayer games in the future.

## Project Structure

```text
set-game/
├── client/                        # React 19 + Vite frontend (ESM)
│   ├── public/
│   ├── src/
│   │   ├── components/            # Shared menu/lobby components
│   │   ├── games/
│   │   │   └── set/               # SET UI (Card, ScorePanel, SetGameView, useSetGame, howToPlay)
│   │   ├── pages/                 # MainMenu, GameRoom
│   │   └── utils/                 # playerId helper
│   ├── index.html
│   ├── vite.config.js
│   ├── eslint.config.js
│   └── package.json
├── server/                        # Node.js + Express + Socket.io backend (CommonJS)
│   ├── server.js                  # Room store, Socket.io events, production static serving
│   ├── .env.example
│   └── package.json
├── shared/                        # Pure game logic with zero DOM/React/network deps (ESM)
│   ├── games/
│   │   └── set/
│   │       ├── gameLogic.js       # Deck creation, Fisher-Yates shuffle, isSet, boardHasSet
│   │       ├── rules.js           # Pure dealing, scoring, blocking, timer & game-over rules
│   │       ├── rules.test.js      # Unit tests (node:test)
│   │       └── index.js
│   └── package.json
└── package.json                   # Convenience root scripts
```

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
# Run unit tests for pure SET rules (built-in node:test, no extra dependencies)
bun run test
# or: npm --prefix shared test

# Lint frontend code
bun run lint
```

## Production Deployment

> **Important:** `server/server.js` loads pure game rules directly from `../shared/games/set/index.js` and serves the built frontend from `../client/dist`. Make sure `server/`, `shared/`, and `client/dist/` are deployed together keeping this relative directory layout.

```bash
# 1. Install dependencies
cd client && bun install && cd ..
cd server && npm install --omit=dev && cd ..

# 2. Build the frontend (outputs to client/dist/)
bun run build

# 3. Start the server (serves client/dist/ + handles Socket.io on a single port)
NODE_ENV=production PORT=3001 node server/server.js
```

Open `http://your-server:3001` — Express serves the built frontend from `client/dist/` and Socket.io handles the game.

### Environment Variables (server)

| Variable     | Default                 | Description                               |
|--------------|-------------------------|-------------------------------------------|
| `PORT`       | `3001`                  | Port the server listens on                |
| `NODE_ENV`   | *(unset = development)* | Set to `production` to serve static files |
| `CLIENT_URL` | `http://localhost:5173` | Allowed CORS origin in dev mode only      |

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

The `Upgrade` / `Connection` headers are required for Socket.io's WebSocket transport.

## Tech Stack

- **Frontend (`client/`)**: React 19, Vite 8, React Router v7, Tailwind CSS v4, Framer Motion v12, Socket.io-client
- **Backend (`server/`)**: Node.js (`^20.19.0 || >=22.12.0`, CommonJS), Express 4, Socket.io 4 — in-memory room store, no database required
- **Shared (`shared/`)**: Pure ESM JavaScript modules, tested with Node's built-in `node:test`
