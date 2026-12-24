"use strict";

const crypto = require("crypto");
const { GAME_MODULES, getGameModule } = require("../shared/games/registry.js");
const {
  ABUSE_DEFAULTS,
  isPlainObject,
  getClientIp,
  validatePlayerName,
  validateRoomId,
  sanitizeGameId,
  sanitizeReconnectToken,
  createSlidingWindowLimiter,
} = require("./abuseProtection");

const DEFAULT_RECONNECT_TIMEOUT_MS = 60_000;
const DEFAULT_STALE_ROOM_TTL_MS = 60 * 60 * 1000;
const DEFAULT_CLEANUP_INTERVAL_MS = 30 * 60 * 1000;

function generateRoomId() {
  // Avoid visually ambiguous characters (I, O, 0, 1)
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let id = "";
  for (let i = 0; i < 5; i++)
    id += chars[Math.floor(Math.random() * chars.length)];
  return id;
}

function generatePublicPlayerId() {
  return `p_${crypto.randomBytes(6).toString("hex")}`;
}

/** Public user representation sent over Socket.io (never exposes reconnectToken or socketId). */
function toPublicUser(u) {
  return {
    id: u.id,
    name: u.name,
    role: u.role,
    score: u.score,
    online: u.online,
  };
}

/** Non-spectator player list passed into pure game modules (public IDs only). */
function getGamePlayers(room) {
  return room.users
    .filter((u) => u.role !== "spectator")
    .map((u) => ({
      id: u.id,
      name: u.name,
      role: u.role,
      online: u.online,
    }));
}

/**
 * Attaches game-agnostic room management, reconnect handling, timer scheduling,
 * and generalized Socket.io game events to a Socket.io Server instance.
 */
function attachRoomCore(io, options = {}) {
  const registry = options.registry ?? GAME_MODULES;
  const gameConfig = options.gameConfig ?? {};
  const now = options.now ?? Date.now;
  const reconnectTimeoutMs =
    options.reconnectTimeoutMs ?? DEFAULT_RECONNECT_TIMEOUT_MS;
  const staleRoomTtlMs = options.staleRoomTtlMs ?? DEFAULT_STALE_ROOM_TTL_MS;
  const cleanupIntervalMs =
    options.cleanupIntervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS;
  const log = options.logger ?? console.log;

  const trustProxy = Boolean(options.trustProxy);
  const maxConnectionsPerIp =
    options.maxConnectionsPerIp ?? ABUSE_DEFAULTS.MAX_CONNECTIONS_PER_IP;
  const maxRooms = options.maxRooms ?? ABUSE_DEFAULTS.MAX_ROOMS;
  const maxRoomsPerIp =
    options.maxRoomsPerIp ?? ABUSE_DEFAULTS.MAX_ROOMS_PER_IP;
  const maxUsersPerRoom =
    options.maxUsersPerRoom ?? ABUSE_DEFAULTS.MAX_USERS_PER_ROOM;
  const maxPlayerNameLength =
    options.maxPlayerNameLength ?? ABUSE_DEFAULTS.MAX_PLAYER_NAME_LENGTH;
  const maxReconnectTokenLength =
    options.maxReconnectTokenLength ??
    ABUSE_DEFAULTS.MAX_RECONNECT_TOKEN_LENGTH;

  const roomCreateLimiter = createSlidingWindowLimiter({
    ...ABUSE_DEFAULTS.ROOM_CREATE_RATE_LIMIT,
    ...options.roomCreateRateLimit,
    now,
  });
  const moveLimiter = createSlidingWindowLimiter({
    ...ABUSE_DEFAULTS.MOVE_RATE_LIMIT,
    ...options.moveRateLimit,
    now,
  });
  const lobbyLimiter = createSlidingWindowLimiter({
    ...ABUSE_DEFAULTS.LOBBY_RATE_LIMIT,
    ...options.lobbyRateLimit,
    now,
  });

  const rooms = new Map();
  const connectionsByIp = new Map();
  // `${roomId}:${reconnectToken}` -> reconnect eviction timer handle
  const reconnectTimers = new Map();

  function countRoomsForIp(ip) {
    let count = 0;
    for (const room of rooms.values()) {
      if (room.creatorIp === ip) count++;
    }
    return count;
  }

  function uniqueRoomId() {
    let id;
    do {
      id = generateRoomId();
    } while (rooms.has(id));
    return id;
  }

  function reconnectKey(roomId, token) {
    return `${roomId}:${token}`;
  }

  function configForGame(gameId) {
    return Object.hasOwn(gameConfig, gameId) ? gameConfig[gameId] : {};
  }

  function roomSnapshot(room, viewerUser) {
    const mod = room.gameModule;
    const view =
      room.gameState !== null
        ? mod.getView(
            room.gameState,
            { id: viewerUser.id, role: viewerUser.role },
            { players: getGamePlayers(room), now: now() },
          )
        : null;

    return {
      id: room.id,
      gameId: room.gameId,
      gameName: mod.name,
      status: room.status,
      adminId: room.adminId,
      minPlayers: mod.minPlayers,
      maxPlayers: mod.maxPlayers,
      users: room.users.map(toPublicUser),
      view,
    };
  }

  function finishGame(room) {
    room.status = "finished";
    clearTimeout(room.gameTimer);
    room.gameTimer = null;

    const results =
      room.gameState !== null
        ? room.gameModule.getResults(room.gameState, getGamePlayers(room))
        : [];

    io.to(room.id).emit("game_over", {
      gameId: room.gameId,
      results,
    });
  }

  function scheduleGameTimer(room) {
    clearTimeout(room.gameTimer);
    room.gameTimer = null;

    if (room.status !== "playing" || room.gameState === null) return;

    const deadline = room.gameModule.getTimerDeadline(room.gameState);
    if (typeof deadline !== "number") return;

    const delay = Math.max(0, deadline - now());
    room.gameTimer = setTimeout(() => {
      handleGameTimeout(room);
    }, delay);
  }

  /**
   * Unified transition pipeline: after EVERY state change (init, move accepted/rejected,
   * timeout, onPlayersChanged) persists state, syncs scores, checks isOver, and reschedules timer.
   */
  function commitGameTransition(room, nextState) {
    room.gameState = nextState;
    room.lastActivity = now();

    const scores = room.gameModule.getScores(nextState);
    for (const u of room.users) {
      if (u.role !== "spectator" && Object.hasOwn(scores, u.id)) {
        u.score = scores[u.id];
      }
    }

    if (room.gameModule.isOver(nextState)) {
      finishGame(room);
      log(`[${room.id}] game over`);
      return { finished: true };
    }

    scheduleGameTimer(room);
    return { finished: false };
  }

  function emitPersonalizedGameStarted(room) {
    for (const u of room.users) {
      if (!u.online) continue;
      const sock = io.sockets.sockets.get(u.socketId);
      if (sock) {
        sock.emit("game_started", { room: roomSnapshot(room, u) });
      }
    }
  }

  function emitPersonalizedStateUpdate(room, event = null) {
    const publicUsers = room.users.map(toPublicUser);
    const players = getGamePlayers(room);
    const currentNow = now();

    for (const u of room.users) {
      if (!u.online) continue;
      const sock = io.sockets.sockets.get(u.socketId);
      if (!sock) continue;
      const view = room.gameModule.getView(
        room.gameState,
        { id: u.id, role: u.role },
        { players, now: currentNow },
      );
      sock.emit("game_state_updated", {
        users: publicUsers,
        view,
        event,
      });
    }
  }

  function handleGameTimeout(room) {
    if (room.status !== "playing" || room.gameState === null) return;

    const res = room.gameModule.onTimeout(room.gameState, {
      players: getGamePlayers(room),
      now: now(),
      config: configForGame(room.gameId),
    });

    const { finished } = commitGameTransition(room, res.state);
    if (!finished && res.changed) {
      emitPersonalizedStateUpdate(room, res.event ?? null);
    }
  }

  function notifyPlayersChanged(room) {
    if (room.status !== "playing" || room.gameState === null) return;

    const res = room.gameModule.onPlayersChanged(room.gameState, {
      players: getGamePlayers(room),
      now: now(),
      config: configForGame(room.gameId),
    });

    const { finished } = commitGameTransition(room, res.state);
    if (!finished && res.changed) {
      emitPersonalizedStateUpdate(room, res.event ?? null);
    }
  }

  function reassignAdmin(room, leavingUser) {
    if (room.adminId !== leavingUser.id) return;
    const next =
      room.users.find(
        (u) => u.id !== leavingUser.id && u.role !== "spectator" && u.online,
      ) ??
      room.users.find(
        (u) => u.id !== leavingUser.id && u.role !== "spectator",
      ) ??
      room.users.find((u) => u.id !== leavingUser.id);

    if (next) {
      if (leavingUser.role === "admin") leavingUser.role = "player";
      next.role = "admin";
      room.adminId = next.id;
      log(`[${room.id}] admin → "${next.name}"`);
    }
  }

  function handleLeave(socket) {
    const roomId = socket.data.roomId;
    if (!roomId) return;

    const room = rooms.get(roomId);
    if (!room) return;

    delete socket.data.roomId;
    socket.leave(roomId);

    const user = room.users.find((u) => u.socketId === socket.id);
    if (!user) return;

    if (user.reconnectToken) {
      const key = reconnectKey(roomId, user.reconnectToken);
      clearTimeout(reconnectTimers.get(key));
      reconnectTimers.delete(key);
    }

    evictUser(room, user);
  }

  function evictUser(room, user) {
    room.users = room.users.filter((u) => u !== user);

    log(`[${room.id}] "${user.name}" evicted — ${room.users.length} remaining`);

    if (room.users.length === 0) {
      clearTimeout(room.gameTimer);
      room.gameTimer = null;
      rooms.delete(room.id);
      log(`[${room.id}] deleted — empty`);
      return;
    }

    if (room.status === "playing") {
      const activePlayers = room.users.filter((u) => u.role !== "spectator");
      if (activePlayers.length < room.gameModule.minPlayers) {
        finishGame(room);
        log(
          `[${room.id}] game over — only ${activePlayers.length} active player(s) left`,
        );
        return;
      }
    }

    reassignAdmin(room, user);

    io.to(room.id).emit("room_updated", {
      adminId: room.adminId,
      users: room.users.map(toPublicUser),
    });

    notifyPlayersChanged(room);
  }

  // ── Socket.io event handlers ────────────────────────────────────────────────

  io.on("connection", (socket) => {
    const clientIp = getClientIp(socket, trustProxy);
    const activeForIp = connectionsByIp.get(clientIp) ?? 0;
    if (activeForIp >= maxConnectionsPerIp) {
      socket.emit("error", {
        message: "Забагато одночасних підключень з однієї адреси.",
      });
      socket.disconnect(true);
      return;
    }
    connectionsByIp.set(clientIp, activeForIp + 1);
    let connectionReleased = false;

    socket.on("create_room", (rawPayload) => {
      if (!lobbyLimiter.consume(socket.id)) {
        return socket.emit("error", {
          message: "Забагато запитів. Зачекай кілька секунд.",
        });
      }

      const payload = isPlainObject(rawPayload) ? rawPayload : {};
      const nameCheck = validatePlayerName(
        payload.playerName,
        maxPlayerNameLength,
      );
      if (!nameCheck.ok) {
        return socket.emit("error", { message: nameCheck.message });
      }
      const name = nameCheck.name;

      const gameCheck = sanitizeGameId(payload.gameId);
      const mod = gameCheck.valid
        ? getGameModule(gameCheck.gameId, registry)
        : null;
      if (!mod) {
        return socket.emit("error", {
          message: `Невідома гра "${gameCheck.safeLabel}".`,
        });
      }

      // Leave previous room first so a single socket cannot orphan multiple rooms
      if (socket.data.roomId) {
        handleLeave(socket);
      }

      if (rooms.size >= maxRooms) {
        return socket.emit("error", {
          message:
            "Досягнуто ліміту активних кімнат на сервері. Спробуй пізніше.",
        });
      }

      if (countRoomsForIp(clientIp) >= maxRoomsPerIp) {
        return socket.emit("error", {
          message: "Забагато активних кімнат з однієї адреси.",
        });
      }

      if (!roomCreateLimiter.consume(clientIp)) {
        return socket.emit("error", {
          message: "Забагато створених кімнат поспіль. Зачекай хвилину.",
        });
      }

      const reconnectToken = sanitizeReconnectToken(
        payload.playerId,
        maxReconnectTokenLength,
      );

      const roomId = uniqueRoomId();
      const adminUser = {
        id: generatePublicPlayerId(),
        socketId: socket.id,
        reconnectToken,
        name,
        role: "admin",
        score: 0,
        online: true,
      };

      const room = {
        id: roomId,
        gameId: mod.id,
        gameModule: mod,
        creatorIp: clientIp,
        status: "waiting",
        adminId: adminUser.id,
        users: [adminUser],
        gameState: null,
        gameTimer: null,
        lastActivity: now(),
      };

      rooms.set(roomId, room);
      socket.join(roomId);
      socket.data.roomId = roomId;

      socket.emit("room_joined", {
        selfId: adminUser.id,
        role: "admin",
        room: roomSnapshot(room, adminUser),
      });
      log(`[${roomId}] (${mod.id}) created by "${name}" (${adminUser.id})`);
    });

    socket.on("join_room", (rawPayload) => {
      if (!lobbyLimiter.consume(socket.id)) {
        return socket.emit("error", {
          message: "Забагато запитів. Зачекай кілька секунд.",
        });
      }

      const payload = isPlainObject(rawPayload) ? rawPayload : {};
      const nameCheck = validatePlayerName(
        payload.playerName,
        maxPlayerNameLength,
      );
      if (!nameCheck.ok) {
        return socket.emit("error", { message: nameCheck.message });
      }
      const name = nameCheck.name;

      const roomCheck = validateRoomId(payload.roomId);
      if (!roomCheck.ok) {
        return socket.emit("error", { message: roomCheck.message });
      }
      const rid = roomCheck.roomId;

      const room = rooms.get(rid);
      if (!room) {
        return socket.emit("error", {
          message: `Кімнату "${rid}" не знайдено.`,
        });
      }

      // Leave a different room before joining this one, but keep membership
      // when re-joining the same room (e.g. MainMenu -> GameRoom mount).
      if (socket.data.roomId && socket.data.roomId !== rid) {
        handleLeave(socket);
      }

      const reconnectToken = sanitizeReconnectToken(
        payload.playerId,
        maxReconnectTokenLength,
      );

      // Reconnect by secret reconnect token (playerId) or same socket
      const returning = room.users.find(
        (u) =>
          u.socketId === socket.id ||
          (reconnectToken !== null && u.reconnectToken === reconnectToken),
      );
      if (returning) {
        if (returning.reconnectToken) {
          const key = reconnectKey(rid, returning.reconnectToken);
          clearTimeout(reconnectTimers.get(key));
          reconnectTimers.delete(key);
        }

        if (returning.socketId && returning.socketId !== socket.id) {
          const prevSock = io.sockets.sockets.get(returning.socketId);
          if (prevSock) {
            delete prevSock.data.roomId;
            prevSock.leave(rid);
          }
        }

        returning.socketId = socket.id;
        returning.online = true;
        room.lastActivity = now();

        socket.join(rid);
        socket.data.roomId = rid;

        socket.emit("room_joined", {
          selfId: returning.id,
          role: returning.role,
          room: roomSnapshot(room, returning),
        });
        socket.to(rid).emit("room_updated", {
          adminId: room.adminId,
          users: room.users.map(toPublicUser),
        });
        log(`[${rid}] "${returning.name}" reconnected`);
        return;
      }

      if (room.users.length >= maxUsersPerRoom) {
        return socket.emit("error", {
          message: "Кімната переповнена.",
        });
      }

      const activePlayers = room.users.filter(
        (u) => u.role !== "spectator",
      ).length;
      const role =
        room.status !== "waiting" || activePlayers >= room.gameModule.maxPlayers
          ? "spectator"
          : "player";

      const newUser = {
        id: generatePublicPlayerId(),
        socketId: socket.id,
        reconnectToken,
        name,
        role,
        score: 0,
        online: true,
      };

      room.users.push(newUser);
      room.lastActivity = now();
      socket.join(rid);
      socket.data.roomId = rid;

      socket.emit("room_joined", {
        selfId: newUser.id,
        role,
        room: roomSnapshot(room, newUser),
      });
      socket.to(rid).emit("room_updated", {
        adminId: room.adminId,
        users: room.users.map(toPublicUser),
      });
      log(`[${rid}] "${name}" joined as ${role}`);
    });

    socket.on("get_rooms", () => {
      if (!lobbyLimiter.consume(socket.id)) return;

      const list = [];
      for (const room of rooms.values()) {
        if (room.status === "waiting") {
          const admin = room.users.find((u) => u.id === room.adminId);
          list.push({
            id: room.id,
            gameId: room.gameId,
            gameName: room.gameModule.name,
            playerCount: room.users.length,
            maxPlayers: room.gameModule.maxPlayers,
            adminName: admin?.name ?? null,
          });
        }
      }
      socket.emit("rooms_list", list);
    });

    socket.on("start_game", () => {
      if (!lobbyLimiter.consume(socket.id)) return;

      const room = rooms.get(socket.data.roomId);
      if (!room || room.status !== "waiting") return;

      const caller = room.users.find((u) => u.socketId === socket.id);
      if (!caller || room.adminId !== caller.id) return;

      const activeOnline = room.users.filter(
        (u) => u.role !== "spectator" && u.online !== false,
      ).length;
      if (activeOnline < room.gameModule.minPlayers) return;

      for (const u of room.users) u.score = 0;
      room.status = "playing";

      const initialState = room.gameModule.init({
        players: getGamePlayers(room),
        now: now(),
        config: configForGame(room.gameId),
      });

      const { finished } = commitGameTransition(room, initialState);
      if (!finished) {
        emitPersonalizedGameStarted(room);
        log(`[${room.id}] (${room.gameId}) game started`);
      }
    });

    socket.on("game_move", (rawPayload) => {
      // Drop flood moves silently — emitting "error" would kick GameRoom into ErrorScreen.
      if (!moveLimiter.consume(socket.id)) return;
      if (!isPlainObject(rawPayload)) return;

      const room = rooms.get(socket.data.roomId);
      if (!room || room.status !== "playing" || room.gameState === null) return;

      const user = room.users.find((u) => u.socketId === socket.id);
      if (!user || user.role === "spectator") return;

      const currentNow = now();
      const players = getGamePlayers(room);
      const res = room.gameModule.applyMove(room.gameState, rawPayload, {
        playerId: user.id,
        players,
        now: currentNow,
        config: configForGame(room.gameId),
      });

      if (!res || res.status === "ignored") return;

      if (res.status === "rejected") {
        const callerView = room.gameModule.getView(
          res.state,
          { id: user.id, role: user.role },
          { players, now: currentNow },
        );
        socket.emit("game_move_rejected", {
          reason: res.reason,
          view: callerView,
        });

        const { finished } = commitGameTransition(room, res.state);
        if (!finished && res.broadcast) {
          emitPersonalizedStateUpdate(room, res.event ?? null);
        }
        return;
      }

      if (res.status === "accepted") {
        const { finished } = commitGameTransition(room, res.state);
        if (!finished) {
          emitPersonalizedStateUpdate(room, res.event ?? null);
        }
      }
    });

    socket.on("leave_room", () => handleLeave(socket));

    socket.on("disconnect", () => {
      if (!connectionReleased) {
        connectionReleased = true;
        const nextCount = (connectionsByIp.get(clientIp) ?? 1) - 1;
        if (nextCount <= 0) {
          connectionsByIp.delete(clientIp);
        } else {
          connectionsByIp.set(clientIp, nextCount);
        }
      }
      moveLimiter.delete(socket.id);
      lobbyLimiter.delete(socket.id);

      const roomId = socket.data.roomId;
      if (!roomId) return;
      const room = rooms.get(roomId);
      if (!room) return;

      const user = room.users.find((u) => u.socketId === socket.id);
      if (!user) return;

      delete socket.data.roomId;
      socket.leave(roomId);

      user.online = false;
      room.lastActivity = now();

      reassignAdmin(room, user);

      io.to(roomId).emit("room_updated", {
        adminId: room.adminId,
        users: room.users.map(toPublicUser),
      });
      log(
        `[${roomId}] "${user.name}" disconnected — ${Math.round(reconnectTimeoutMs / 1000)} s reconnect window`,
      );

      if (user.reconnectToken) {
        const key = reconnectKey(roomId, user.reconnectToken);
        reconnectTimers.set(
          key,
          setTimeout(() => {
            reconnectTimers.delete(key);
            evictUser(room, user);
          }, reconnectTimeoutMs),
        );
        notifyPlayersChanged(room);
      } else {
        evictUser(room, user);
      }
    });
  });

  // ── Stale-room cleanup (belt-and-suspenders) ────────────────────────────────
  // Runs periodically and removes any room with no activity within staleRoomTtlMs.
  const cleanupInterval = setInterval(() => {
    const cutoff = now() - staleRoomTtlMs;
    let removed = 0;
    for (const [id, room] of rooms) {
      if (room.lastActivity < cutoff) {
        clearTimeout(room.gameTimer);
        room.gameTimer = null;
        for (const u of room.users) {
          if (u.reconnectToken) {
            const key = reconnectKey(id, u.reconnectToken);
            clearTimeout(reconnectTimers.get(key));
            reconnectTimers.delete(key);
          }
        }
        rooms.delete(id);
        removed++;
      }
    }
    roomCreateLimiter.prune();
    if (removed > 0) {
      log(
        `[cleanup] removed ${removed} stale room(s), ${rooms.size} remaining`,
      );
    }
  }, cleanupIntervalMs);

  function close() {
    clearInterval(cleanupInterval);
    for (const room of rooms.values()) {
      clearTimeout(room.gameTimer);
      room.gameTimer = null;
    }
    for (const timer of reconnectTimers.values()) {
      clearTimeout(timer);
    }
    reconnectTimers.clear();
    rooms.clear();
    connectionsByIp.clear();
    roomCreateLimiter.clear();
    moveLimiter.clear();
    lobbyLimiter.clear();
  }

  return { rooms, connectionsByIp, close };
}

module.exports = { attachRoomCore };
