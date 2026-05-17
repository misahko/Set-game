# SET — Multiplayer Card Game

Real-time multiplayer implementation of the SET card game, built with React + Vite (frontend) and Node.js + Socket.io (backend).

## Development

```bash
# Install frontend dependencies
bun install

# Install server dependencies
cd server && npm install && cd ..

# Start the dev server (frontend, port 5173)
bun dev

# Start the backend server (port 3001) — in a separate terminal
node server/server.js
```

The Vite dev server proxies `/socket.io` requests to `localhost:3001`, so both run independently during development.

## Production deployment

```bash
# 1. Install all dependencies
bun install
cd server && npm install && cd ..

# 2. Build the frontend
bun run build          # outputs to dist/

# 3. Start the server (serves frontend + handles sockets on a single port)
NODE_ENV=production PORT=3001 node server/server.js
```

Open `http://your-server:3001` — Express serves the built frontend and Socket.io handles the game.

### Environment variables (server)

| Variable     | Default                    | Description                          |
|--------------|----------------------------|--------------------------------------|
| `PORT`       | `3001`                     | Port the server listens on           |
| `NODE_ENV`   | *(unset = development)*    | Set to `production` to serve static files |
| `CLIENT_URL` | `http://localhost:5173`    | Allowed CORS origin in dev mode only |

### Reverse proxy (nginx example)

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

## Tech stack

- **Frontend**: React 19, Vite 8, React Router v6, Tailwind CSS v4, Framer Motion v12, Socket.io-client
- **Backend**: Node.js ≥18, Express 4, Socket.io 4 — in-memory room store, no database required
