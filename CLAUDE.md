# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
bun dev          # start dev server with HMR
bun build        # production build to dist/
bun preview      # preview production build locally
bun lint         # run ESLint
```

No test framework is configured yet.

## Architecture

React 19 + Vite 8 SPA. JavaScript + JSX. Routing via React Router v6 (`react-router-dom`). Styling via Tailwind CSS v4 (configured with `@tailwindcss/vite` plugin — no `tailwind.config.js` file).

**Routing** (`src/App.jsx`):
- `/` → `src/pages/MainMenu.jsx`
- `/room/:roomId` → `src/pages/RoomPage.jsx`

**MainMenu** composes four components from `src/components/`:
- `PlayerNameInput` — gates all other actions until a name is entered
- `CreateRoomSection` — generates a 5-char room ID (`generateRoomId`) and navigates
- `JoinRoomSection` — manual code entry + navigate
- `OpenRoomsList` — renders `MOCK_ROOMS` (replace with `socket.on('rooms_list', ...)`)

**Socket.io integration points** are marked with `// TODO: socket.emit/socket.on` comments in each component. The main hooks are in `CreateRoomSection`, `JoinRoomSection`, `OpenRoomsList` (join/create events) and `RoomPage` `useEffect` (join/leave lifecycle).

## Tech notes

- ESLint is configured for `react-hooks` and `react-refresh` rules (no TypeScript linting).
- Vite uses `@vitejs/plugin-react` (Oxc transform, not SWC).
- The package manager is **bun** (use `bun` not `npm`/`pnpm`/`yarn`).
- Tailwind v4: styles go in `src/index.css` with `@import "tailwindcss"` — no config file needed.
