"use strict";

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const {
  generateDeck,
  dealInitialBoard,
  areAllActivePlayersBlocked,
  resolveAllBlocked,
  evaluateSetClaim,
  dealTimerCards,
  rankPlayersByScore,
} = require("../shared/games/set/index.js");

// ── App setup ─────────────────────────────────────────────────────────────────

const app = express();
const server = http.createServer(app);

const isProd = process.env.NODE_ENV === "production";

const io = new Server(server, {
  cors: isProd
    ? false
    : {
        origin: process.env.CLIENT_URL ?? "http://localhost:5173",
        methods: ["GET", "POST"],
      },
});

if (isProd) {
  const distDir = path.join(__dirname, "../client/dist");
  app.use(express.static(distDir));
  app.get("/health", (_, res) =>
    res.json({ status: "ok", rooms: rooms.size, uptime: process.uptime() }),
  );
  app.get("*", (_, res) => res.sendFile(path.join(distDir, "index.html")));
} else {
  app.get("/health", (_, res) =>
    res.json({ status: "ok", rooms: rooms.size, uptime: process.uptime() }),
  );
}

// ── In-memory store ───────────────────────────────────────────────────────────
// Map<roomId: string, Room>
//
// Room shape:
// {
//   id:           string          — 5-char uppercase code
//   status:       'waiting' | 'playing' | 'finished'
//   adminId:      string          — socket.id of the admin
//   users:        User[]          — all connected users
//   deck:         Card[]          — remaining draw pile
//   board:        Card[]          — face-up cards (≥12 while sets exist)
//   lastActivity: number          — Date.now() timestamp for stale cleanup
// }
//
// User shape: { id, playerId, name, role: 'admin'|'player'|'spectator', score, online: boolean }
// Card shape: { id, shape, color, shading, count }

const rooms = new Map();

// playerId → reconnect timer handle (60-second window to rejoin after disconnect)
const reconnectTimers = new Map();

// ── Pure helpers ──────────────────────────────────────────────────────────────

function generateRoomId() {
  // Avoid visually ambiguous characters (I, O, 0, 1)
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  for (let i = 0; i < 5; i++)
    id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

function uniqueRoomId() {
  let id;
  do {
    id = generateRoomId();
  } while (rooms.has(id));
  return id;
}

/** Returns the subset of room data the client is allowed to see (no full deck). */
function roomSnapshot(room) {
  return {
    id: room.id,
    status: room.status,
    adminId: room.adminId,
    users: room.users,
    board: room.board,
    deckSize: room.deck.length,
    blockedPlayerIds: room.blockedPlayerIds ?? [],
    round: room.round ?? 0,
    roundTimerEndsAt: room.roundTimerEndsAt ?? null,
  };
}

const ROUND_TIMEOUT_MS = 3 * 60 * 1000;

/**
 * Starts (or restarts) a 3-minute inactivity timer for the room.
 * If nobody finds a set in time, 3 cards are added and all players are unblocked.
 */
function startRoundTimer(room) {
  clearTimeout(room.roundTimer);
  room.roundTimerEndsAt = Date.now() + ROUND_TIMEOUT_MS;
  room.roundTimer = setTimeout(() => {
    if (room.status !== "playing") return;

    const timerResult = dealTimerCards(room.board, room.deck);
    room.board = timerResult.board;
    room.deck = timerResult.deck;

    if (timerResult.gameOver) {
      room.status = "finished";
      io.to(room.id).emit("game_over", {
        users: rankPlayersByScore(room.users),
      });
      console.log(`[${room.id}] game over (timer)`);
      return;
    }

    room.blockedPlayerIds = timerResult.blockedPlayerIds;
    room.lastActivity = Date.now();
    startRoundTimer(room);

    io.to(room.id).emit("cards_added", {
      board: room.board,
      deckSize: room.deck.length,
      roundTimerEndsAt: room.roundTimerEndsAt,
    });
    console.log(
      `[${room.id}] +3 cards (3 min timer), board=${room.board.length}, deck=${room.deck.length}`,
    );
  }, ROUND_TIMEOUT_MS);
}

// ── Socket.io event handlers ──────────────────────────────────────────────────

io.on("connection", (socket) => {
  // ── create_room ─────────────────────────────────────────────────────────────
  // Payload: { playerName: string, playerId?: string }
  // Creates a new room, emits 'room_joined' back to caller.
  socket.on("create_room", ({ playerName, playerId } = {}) => {
    const name = playerName?.trim();
    if (!name) return socket.emit("error", { message: "Вкажи своє ім'я." });

    const roomId = uniqueRoomId();
    const room = {
      id: roomId,
      status: "waiting",
      adminId: socket.id,
      users: [
        {
          id: socket.id,
          playerId: playerId || socket.id,
          name,
          role: "admin",
          score: 0,
          online: true,
        },
      ],
      deck: [],
      board: [],
      lastActivity: Date.now(),
    };
    rooms.set(roomId, room);
    socket.join(roomId);
    socket.data.roomId = roomId;

    socket.emit("room_joined", { role: "admin", room: roomSnapshot(room) });
    console.log(`[${roomId}] created by "${name}" (${socket.id})`);
  });

  // ── join_room ────────────────────────────────────────────────────────────────
  // Payload: { roomId: string, playerName: string, playerId?: string }
  // Assigns role based on current room state, emits 'room_joined' to caller
  // and 'room_updated' to everyone else in the room.
  socket.on("join_room", ({ roomId, playerName, playerId } = {}) => {
    const name = playerName?.trim();
    if (!name) return socket.emit("error", { message: "Вкажи своє ім'я." });

    const rid = roomId?.trim().toUpperCase();
    const room = rooms.get(rid);
    if (!room)
      return socket.emit("error", { message: `Кімнату "${rid}" не знайдено.` });

    // Reconnect by playerId: restore the user's session
    const returning =
      playerId && room.users.find((u) => u.playerId === playerId);
    if (returning) {
      // Cancel the pending eviction timer
      const timer = reconnectTimers.get(playerId);
      clearTimeout(timer);
      reconnectTimers.delete(playerId);

      // Update blockedPlayerIds and adminId to the new socket.id
      if (room.blockedPlayerIds) {
        const idx = room.blockedPlayerIds.indexOf(returning.id);
        if (idx !== -1) room.blockedPlayerIds[idx] = socket.id;
      }
      if (room.adminId === returning.id) room.adminId = socket.id;

      returning.id = socket.id;
      returning.online = true;
      room.lastActivity = Date.now();

      socket.join(rid);
      socket.data.roomId = rid;

      socket.emit("room_joined", {
        role: returning.role,
        room: roomSnapshot(room),
      });
      socket.to(rid).emit("room_updated", { users: room.users });
      console.log(`[${rid}] "${returning.name}" reconnected`);
      return;
    }

    // Spectator if game already started OR active player slots are full (max 4)
    const activePlayers = room.users.filter(
      (u) => u.role !== "spectator",
    ).length;
    const role =
      room.status !== "waiting" || activePlayers >= 4 ? "spectator" : "player";

    room.users.push({
      id: socket.id,
      playerId: playerId || socket.id,
      name,
      role,
      score: 0,
      online: true,
    });
    room.lastActivity = Date.now();
    socket.join(rid);
    socket.data.roomId = rid;

    socket.emit("room_joined", { role, room: roomSnapshot(room) });
    socket.to(rid).emit("room_updated", { users: room.users });
    console.log(`[${rid}] "${name}" joined as ${role}`);
  });

  // ── get_rooms ─────────────────────────────────────────────────────────────
  // No payload.  Returns the list of waiting rooms for the lobby.
  socket.on("get_rooms", () => {
    const list = [];
    for (const room of rooms.values()) {
      if (room.status === "waiting") {
        const admin = room.users.find((u) => u.id === room.adminId);
        list.push({
          id: room.id,
          playerCount: room.users.length,
          maxPlayers: 4,
          adminName: admin?.name ?? null,
        });
      }
    }
    socket.emit("rooms_list", list);
  });

  // ── start_game ───────────────────────────────────────────────────────────────
  // No payload (server reads room from socket.data).
  // Only the admin of a waiting room can start. Requires ≥2 active players.
  socket.on("start_game", () => {
    const room = rooms.get(socket.data.roomId);
    if (!room) return;
    if (room.adminId !== socket.id) return;
    if (room.status !== "waiting") return;

    const activePlayers = room.users.filter(
      (u) => u.role !== "spectator" && u.online !== false,
    ).length;
    if (activePlayers < 2) return;

    const initial = dealInitialBoard(generateDeck());
    room.board = initial.board;
    room.deck = initial.deck;
    room.status = "playing";
    room.blockedPlayerIds = initial.blockedPlayerIds;
    room.round = initial.round;
    room.lastActivity = Date.now();

    startRoundTimer(room);

    io.to(room.id).emit("game_started", { room: roomSnapshot(room) });
    console.log(
      `[${room.id}] game started — board: ${room.board.length}, deck: ${room.deck.length}`,
    );
  });

  // ── check_set ────────────────────────────────────────────────────────────────
  // Payload: { cardIds: [number, number, number] }
  // Round-based: wrong guess blocks the player for the rest of the round.
  // When all active players are blocked, the round is skipped (new round starts).
  socket.on("check_set", ({ cardIds } = {}) => {
    const room = rooms.get(socket.data.roomId);
    if (!room || room.status !== "playing") return;

    const result = evaluateSetClaim(
      {
        board: room.board,
        deck: room.deck,
        users: room.users,
        blockedPlayerIds: room.blockedPlayerIds,
        round: room.round,
      },
      { playerId: socket.id, cardIds },
    );

    if (result.outcome === "ignored") return;

    if (result.outcome === "taken") {
      return socket.emit("set_invalid", { reason: result.reason });
    }

    if (result.outcome === "blocked") {
      room.blockedPlayerIds = result.blockedPlayerIds;
      socket.emit("set_blocked", { round: result.blockedRound });
      return;
    }

    if (
      result.outcome === "round_skipped" ||
      result.outcome === "blocked_game_over"
    ) {
      socket.emit("set_blocked", { round: result.blockedRound });
      room.blockedPlayerIds = result.blockedPlayerIds;
      room.round = result.round;
      room.board = result.board;
      room.deck = result.deck;
      room.lastActivity = Date.now();

      if (result.gameOver) {
        room.status = "finished";
        io.to(room.id).emit("game_over", {
          users: rankPlayersByScore(room.users),
        });
        console.log(`[${room.id}] game over`);
        return;
      }

      io.to(room.id).emit("round_skipped", { room: roomSnapshot(room) });
      console.log(`[${room.id}] round skipped — new round: ${room.round}`);
      return;
    }

    // ── Valid set ─────────────────────────────────────────────────────────────

    room.board = result.board;
    room.deck = result.deck;
    for (const u of room.users) {
      const updated = result.users.find((nu) => nu.id === u.id);
      if (updated) u.score = updated.score;
    }
    room.blockedPlayerIds = result.blockedPlayerIds;
    room.round = result.round;
    room.lastActivity = Date.now();

    if (result.gameOver) {
      room.status = "finished";
      io.to(room.id).emit("game_over", {
        users: rankPlayersByScore(room.users),
      });
      console.log(`[${room.id}] game over`);
      return;
    }

    startRoundTimer(room);

    io.to(room.id).emit("board_updated", {
      board: room.board,
      users: room.users,
      deckSize: room.deck.length,
      round: room.round,
      roundTimerEndsAt: room.roundTimerEndsAt,
      lastSet: result.lastSet,
    });
  });

  // ── leave_room (explicit navigation) ────────────────────────────────────────
  socket.on("leave_room", () => handleLeave(socket));

  // ── disconnect (browser close / network drop) ────────────────────────────────
  // Mark the player as offline and give them 60 seconds to reconnect.
  // If they don't reconnect, evict them via evictUser().
  socket.on("disconnect", () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const room = rooms.get(roomId);
    if (!room) return;

    const user = room.users.find((u) => u.id === socket.id);
    if (!user) return;

    delete socket.data.roomId;
    socket.leave(roomId);

    user.online = false;
    room.lastActivity = Date.now();

    // Reassign admin immediately so others can still control the room
    if (room.adminId === socket.id) {
      const next =
        room.users.find((u) => u.id !== socket.id && u.role !== "spectator") ??
        room.users.find((u) => u.id !== socket.id);
      if (next) {
        next.role = "admin";
        room.adminId = next.id;
        console.log(
          `[${roomId}] admin → "${next.name}" (${user.name} disconnected)`,
        );
      }
    }

    io.to(roomId).emit("room_updated", { users: room.users });
    console.log(
      `[${roomId}] "${user.name}" disconnected — 60 s reconnect window`,
    );

    if (user.playerId) {
      reconnectTimers.set(
        user.playerId,
        setTimeout(() => {
          reconnectTimers.delete(user.playerId);
          evictUser(room, user);
        }, 60_000),
      );
      applyAllBlockedIfNeeded(room);
    } else {
      // No persistent ID — evict immediately (legacy behaviour)
      evictUser(room, user);
    }
  });
});

// ── Explicit leave (player clicks "Вийти") ────────────────────────────────────

function handleLeave(socket) {
  const roomId = socket.data.roomId;
  if (!roomId) return;

  const room = rooms.get(roomId);
  if (!room) return;

  delete socket.data.roomId;
  socket.leave(roomId);

  const user = room.users.find((u) => u.id === socket.id);
  if (!user) return;

  // Cancel any pending reconnect timer for this player
  if (user.playerId) {
    clearTimeout(reconnectTimers.get(user.playerId));
    reconnectTimers.delete(user.playerId);
  }

  evictUser(room, user);
}

// ── Shared eviction logic ─────────────────────────────────────────────────────
// Called either immediately (explicit leave) or after the 60-second timer.

function evictUser(room, user) {
  room.users = room.users.filter((u) => u !== user);
  room.blockedPlayerIds = (room.blockedPlayerIds ?? []).filter(
    (id) => id !== user.id,
  );

  console.log(
    `[${room.id}] "${user.name}" evicted — ${room.users.length} remaining`,
  );

  // Delete the room when it becomes empty
  if (room.users.length === 0) {
    clearTimeout(room.roundTimer);
    rooms.delete(room.id);
    console.log(`[${room.id}] deleted — empty`);
    return;
  }

  // End the game if fewer than 2 active players remain
  if (room.status === "playing") {
    const activePlayers = room.users.filter((u) => u.role !== "spectator");
    if (activePlayers.length < 2) {
      room.status = "finished";
      clearTimeout(room.roundTimer);
      io.to(room.id).emit("game_over", {
        users: rankPlayersByScore(room.users),
      });
      console.log(
        `[${room.id}] game over — only ${activePlayers.length} active player(s) left`,
      );
      return;
    }
  }

  // Re-assign admin if needed (only if not already reassigned on disconnect)
  if (room.adminId === user.id) {
    const next =
      room.users.find((u) => u.role !== "spectator") ?? room.users[0];
    if (next) {
      next.role = "admin";
      room.adminId = next.id;
      console.log(`[${room.id}] new admin: "${next.name}"`);
    }
  }

  io.to(room.id).emit("room_updated", { users: room.users });
  applyAllBlockedIfNeeded(room);
}

function applyAllBlockedIfNeeded(room) {
  if (room.status !== "playing") return;
  if (!areAllActivePlayersBlocked(room.users, room.blockedPlayerIds ?? [])) {
    return;
  }

  const result = resolveAllBlocked({
    board: room.board,
    deck: room.deck,
    users: room.users,
    round: room.round,
  });
  room.blockedPlayerIds = result.blockedPlayerIds;
  room.round = result.round;
  room.board = result.board;
  room.deck = result.deck;
  room.lastActivity = Date.now();

  if (result.gameOver) {
    room.status = "finished";
    io.to(room.id).emit("game_over", {
      users: rankPlayersByScore(room.users),
    });
    console.log(`[${room.id}] game over`);
    return;
  }

  io.to(room.id).emit("round_skipped", { room: roomSnapshot(room) });
  console.log(`[${room.id}] round skipped — new round: ${room.round}`);
}

// ── Stale-room cleanup (belt-and-suspenders) ──────────────────────────────────
// Rooms where all players disconnected without an explicit leave_room event
// (e.g. crash, browser kill) are caught here.  Runs every 30 minutes and
// removes any room with no activity in the last 2 hours.

const TWO_HOURS = 60 * 60 * 1000;

setInterval(
  () => {
    const cutoff = Date.now() - TWO_HOURS;
    let removed = 0;
    for (const [id, room] of rooms) {
      if (room.lastActivity < cutoff) {
        clearTimeout(room.roundTimer);
        for (const u of room.users) {
          if (u.playerId) {
            clearTimeout(reconnectTimers.get(u.playerId));
            reconnectTimers.delete(u.playerId);
          }
        }
        rooms.delete(id);
        removed++;
      }
    }
    if (removed > 0)
      console.log(
        `[cleanup] removed ${removed} stale room(s), ${rooms.size} remaining`,
      );
  },
  30 * 60 * 1000,
);

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3001);
server.listen(PORT, () => console.log(`Set server listening on :${PORT}`));
