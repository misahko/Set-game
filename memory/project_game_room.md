---
name: project-game-room
description: GameRoom and Card components built for the Set multiplayer game — architecture, socket integration points, and debug toggles
metadata:
  type: project
---

Built `src/pages/GameRoom.jsx` and `src/components/Card.jsx` for the Set card game.

**Why:** Core game room UI needed for the multiplayer Set game.

**How to apply:** When extending socket integration, all TODO comments in `GameRoom.jsx` `useEffect` mark exactly where `socket.on` handlers go. `DEBUG_ROLE` constant at the top of `GameRoom.jsx` is the single toggle for testing different roles.

Key facts:
- `DEBUG_ROLE` in `GameRoom.jsx` switches between `'admin'` | `'player'` | `'spectator'` for development
- `emitStartGame`, `emitCheckSet`, `emitLeaveRoom` are the three socket emit stubs to replace
- `board_updated` socket event → `setBoardCards(cards)` + `setSelectedCards([])` — Framer Motion handles the animation automatically
- `framer-motion@12` installed; `<motion.div layout>` wraps each card in the 4-col grid
- Card SVG shapes (oval, diamond, squiggle) use viewBox `0 0 80 40`; striped shading uses an SVG `<pattern>` with horizontal lines
- `App.jsx` routes `/room/:roomId` to `GameRoom` (replaced the old `RoomPage`)
