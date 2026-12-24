"use strict";

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { attachRoomCore } = require("./roomCore");
const { ABUSE_DEFAULTS, parsePositiveInt } = require("./abuseProtection");

// ── App setup ─────────────────────────────────────────────────────────────────

const app = express();
app.disable("x-powered-by");

const trustProxy =
  process.env.TRUST_PROXY === "true" || process.env.TRUST_PROXY === "1";
if (trustProxy) {
  app.set("trust proxy", 1);
}

app.use((_, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

const server = http.createServer(app);

const isProd = process.env.NODE_ENV === "production";

const io = new Server(server, {
  maxHttpBufferSize: parsePositiveInt(
    process.env.MAX_WS_BUFFER_BYTES,
    ABUSE_DEFAULTS.MAX_WS_BUFFER_BYTES,
  ),
  connectTimeout: 10_000,
  cors: isProd
    ? false
    : {
        origin: process.env.CLIENT_URL ?? "http://localhost:5173",
        methods: ["GET", "POST"],
      },
});

// ── Room Core ─────────────────────────────────────────────────────────────────

const ROUND_TIMEOUT_MS = parsePositiveInt(
  process.env.ROUND_TIMEOUT_MS,
  3 * 60 * 1000,
);
const STALE_ROOM_TTL_MS = 60 * 60 * 1000;

const core = attachRoomCore(io, {
  staleRoomTtlMs: STALE_ROOM_TTL_MS,
  trustProxy,
  maxConnectionsPerIp: parsePositiveInt(
    process.env.MAX_CONNECTIONS_PER_IP,
    ABUSE_DEFAULTS.MAX_CONNECTIONS_PER_IP,
  ),
  maxRooms: parsePositiveInt(process.env.MAX_ROOMS, ABUSE_DEFAULTS.MAX_ROOMS),
  maxRoomsPerIp: parsePositiveInt(
    process.env.MAX_ROOMS_PER_IP,
    ABUSE_DEFAULTS.MAX_ROOMS_PER_IP,
  ),
  maxUsersPerRoom: parsePositiveInt(
    process.env.MAX_USERS_PER_ROOM,
    ABUSE_DEFAULTS.MAX_USERS_PER_ROOM,
  ),
  maxPlayerNameLength: parsePositiveInt(
    process.env.MAX_PLAYER_NAME_LENGTH,
    ABUSE_DEFAULTS.MAX_PLAYER_NAME_LENGTH,
  ),
  roomCreateRateLimit: {
    max: parsePositiveInt(
      process.env.ROOM_CREATE_LIMIT_MAX,
      ABUSE_DEFAULTS.ROOM_CREATE_RATE_LIMIT.max,
    ),
    windowMs: parsePositiveInt(
      process.env.ROOM_CREATE_LIMIT_WINDOW_MS,
      ABUSE_DEFAULTS.ROOM_CREATE_RATE_LIMIT.windowMs,
    ),
  },
  moveRateLimit: {
    max: parsePositiveInt(
      process.env.MOVE_RATE_LIMIT_MAX,
      ABUSE_DEFAULTS.MOVE_RATE_LIMIT.max,
    ),
    windowMs: parsePositiveInt(
      process.env.MOVE_RATE_LIMIT_WINDOW_MS,
      ABUSE_DEFAULTS.MOVE_RATE_LIMIT.windowMs,
    ),
  },
  lobbyRateLimit: {
    max: parsePositiveInt(
      process.env.LOBBY_RATE_LIMIT_MAX,
      ABUSE_DEFAULTS.LOBBY_RATE_LIMIT.max,
    ),
    windowMs: parsePositiveInt(
      process.env.LOBBY_RATE_LIMIT_WINDOW_MS,
      ABUSE_DEFAULTS.LOBBY_RATE_LIMIT.windowMs,
    ),
  },
  gameConfig: {
    set: { roundTimeoutMs: ROUND_TIMEOUT_MS },
  },
});

if (isProd) {
  const distDir = path.join(__dirname, "../client/dist");
  app.use(express.static(distDir));
  app.get("/health", (_, res) =>
    res.json({
      status: "ok",
      rooms: core.rooms.size,
      uptime: process.uptime(),
    }),
  );
  app.get("*", (_, res) => res.sendFile(path.join(distDir, "index.html")));
} else {
  app.get("/health", (_, res) =>
    res.json({
      status: "ok",
      rooms: core.rooms.size,
      uptime: process.uptime(),
    }),
  );
}

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3001);
server.listen(PORT, () => console.log(`Game server listening on :${PORT}`));
