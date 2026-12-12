"use strict";

const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");
const { attachRoomCore } = require("./roomCore");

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

// ── Room Core ─────────────────────────────────────────────────────────────────

const ROUND_TIMEOUT_MS = Number(process.env.ROUND_TIMEOUT_MS ?? 3 * 60 * 1000);
const STALE_ROOM_TTL_MS = 60 * 60 * 1000;

const core = attachRoomCore(io, {
  staleRoomTtlMs: STALE_ROOM_TTL_MS,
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
