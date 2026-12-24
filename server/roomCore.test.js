"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const { Server } = require("socket.io");
const { io: Client } = require("../client/node_modules/socket.io-client");
const { attachRoomCore } = require("./roomCore");

/**
 * Tiny dummy game (completely independent of SET) designed to prove Room Core
 * works without SET and supports Dobble-like mechanics:
 * - per-player private view (mySecret visible only to that player)
 * - simultaneous moves with round check (late move -> 'stale_round' without penalty)
 * - time-based penalty block (120ms) scheduled via getTimerDeadline and cleared by onTimeout
 * - onPlayersChanged notification
 */
const PENALTY_MS = 120;

const tinyDuelGame = Object.freeze({
  id: "tiny-duel",
  name: "Tiny Duel",
  description: "Minimal dummy game for Room Core tests",
  minPlayers: 2,
  maxPlayers: 3,
  howToPlay: [],

  init({ players }) {
    const scores = {};
    const secrets = {};
    players.forEach((p, idx) => {
      scores[p.id] = 0;
      secrets[p.id] = `PRIVATE_CARD_${idx + 1}_${p.id}`;
    });

    return {
      round: 1,
      maxRounds: 2,
      target: 42,
      scores,
      secrets,
      blockedUntil: {},
      playersChangedCount: 0,
      finished: false,
    };
  },

  applyMove(state, move, { playerId, now }) {
    if (state.finished) return { status: "ignored" };
    if ((state.blockedUntil[playerId] ?? 0) > now) {
      return { status: "ignored" };
    }

    // Round-tagged simultaneous move: stale round rejected without penalty
    if (typeof move.round === "number" && move.round !== state.round) {
      return {
        status: "rejected",
        state,
        reason: "stale_round",
        broadcast: false,
      };
    }

    // Wrong guess -> time-based penalty lock for PENALTY_MS
    if (move.guess !== state.target) {
      const nextState = {
        ...state,
        blockedUntil: {
          ...state.blockedUntil,
          [playerId]: now + PENALTY_MS,
        },
      };
      return {
        status: "rejected",
        state: nextState,
        reason: "wrong_move",
        broadcast: false,
      };
    }

    const nextScores = {
      ...state.scores,
      [playerId]: (state.scores[playerId] ?? 0) + 1,
    };
    const nextRound = state.round + 1;
    const finished = nextRound > state.maxRounds;

    return {
      status: "accepted",
      state: {
        ...state,
        round: nextRound,
        scores: nextScores,
        blockedUntil: finished ? {} : state.blockedUntil,
        finished,
      },
      event: { type: "round_won", winnerId: playerId, round: state.round },
    };
  },

  getView(state, viewer, { now }) {
    const isPlayer = viewer.role !== "spectator" && viewer.id !== null;
    const blockedUntil = isPlayer ? (state.blockedUntil[viewer.id] ?? null) : null;
    const isBlocked = blockedUntil !== null && blockedUntil > now;

    return {
      round: state.round,
      mySecret: isPlayer ? (state.secrets[viewer.id] ?? null) : null,
      isBlocked,
      blockedUntil: isBlocked ? blockedUntil : null,
      playersChangedCount: state.playersChangedCount,
    };
  },

  getTimerDeadline(state) {
    if (state.finished) return null;
    const deadlines = Object.values(state.blockedUntil).filter(
      (ts) => typeof ts === "number",
    );
    return deadlines.length > 0 ? Math.min(...deadlines) : null;
  },

  onTimeout(state, { now }) {
    if (state.finished) return { state, changed: false, event: null };
    const nextBlocked = {};
    const expired = [];

    for (const [pid, ts] of Object.entries(state.blockedUntil)) {
      if (ts <= now) {
        expired.push(pid);
      } else {
        nextBlocked[pid] = ts;
      }
    }

    if (expired.length === 0) {
      return { state, changed: false, event: null };
    }

    return {
      state: { ...state, blockedUntil: nextBlocked },
      changed: true,
      event: { type: "penalty_expired", playerIds: expired },
    };
  },

  onPlayersChanged(state) {
    if (state.finished) return { state, changed: false, event: null };
    return {
      state: { ...state, playersChangedCount: state.playersChangedCount + 1 },
      changed: true,
      event: { type: "players_changed" },
    };
  },

  isOver(state) {
    return Boolean(state.finished);
  },

  getScores(state) {
    return { ...state.scores };
  },

  getResults(state, players) {
    return players
      .filter((p) => p.role !== "spectator")
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: state.scores[p.id] ?? 0,
      }))
      .sort((a, b) => b.score - a.score)
      .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
  },
});

function waitEvent(socket, event, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timeout waiting for "${event}"`));
    }, timeoutMs);
    function handler(payload) {
      clearTimeout(t);
      resolve(payload);
    }
    socket.once(event, handler);
  });
}

describe("Room Core with tiny dummy game (no SET registered)", () => {
  let httpServer;
  let io;
  let core;
  let baseUrl;
  let clients;

  beforeEach(async () => {
    clients = [];
    httpServer = http.createServer();
    io = new Server(httpServer);
    core = attachRoomCore(io, {
      registry: { [tinyDuelGame.id]: tinyDuelGame },
      reconnectTimeoutMs: 180,
      cleanupIntervalMs: 60_000,
      logger: () => {},
    });
    await new Promise((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterEach(async () => {
    for (const c of clients) c.disconnect();
    core.close();
    await new Promise((resolve) => io.close(resolve));
  });

  async function connect() {
    const s = Client(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
    });
    clients.push(s);
    await waitEvent(s, "connect");
    return s;
  }

  it("rejects unknown gameId (including unregistered 'set') on create_room", async () => {
    const c1 = await connect();

    const err1P = waitEvent(c1, "error");
    c1.emit("create_room", {
      gameId: "set",
      playerName: "Alice",
      playerId: "sec-1",
    });
    const err1 = await err1P;
    assert.ok(err1.message.includes("set"));

    const err2P = waitEvent(c1, "error");
    c1.emit("create_room", {
      gameId: "unknown",
      playerName: "Alice",
      playerId: "sec-1",
    });
    const err2 = await err2P;
    assert.ok(err2.message.includes("unknown"));
    assert.equal(core.rooms.size, 0);
  });

  it("isolates per-player private views, never leaks secret playerId, handles stale rounds and timed penalty locks", async () => {
    const SECRET_A = "top_secret_token_alice";
    const SECRET_B = "top_secret_token_bob";
    const SECRET_S = "top_secret_token_spec";

    const receivedPayloads = [];
    const track = (sock) => {
      for (const ev of [
        "room_joined",
        "room_updated",
        "rooms_list",
        "game_started",
        "game_state_updated",
        "game_move_rejected",
        "game_over",
      ]) {
        sock.on(ev, (p) => receivedPayloads.push({ ev, raw: JSON.stringify(p) }));
      }
    };

    const a = await connect();
    const b = await connect();
    const spec = await connect();
    track(a);
    track(b);
    track(spec);

    // Create & join
    const crP = waitEvent(a, "room_joined");
    a.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "Alice",
      playerId: SECRET_A,
    });
    const { selfId: aliceId, room } = await crP;

    const jrP = waitEvent(b, "room_joined");
    b.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: SECRET_B,
    });
    const { selfId: bobId } = await jrP;

    // Start game -> each player gets ONLY their own private secret
    const stAP = waitEvent(a, "game_started");
    const stBP = waitEvent(b, "game_started");
    a.emit("start_game");
    const [{ room: roomA }, { room: roomB }] = await Promise.all([stAP, stBP]);

    assert.equal(roomA.view.mySecret, `PRIVATE_CARD_1_${aliceId}`);
    assert.equal(roomB.view.mySecret, `PRIVATE_CARD_2_${bobId}`);
    assert.notEqual(roomA.view.mySecret, roomB.view.mySecret);

    // Spectator joins mid-game -> receives null for private card
    const specP = waitEvent(spec, "room_joined");
    spec.emit("join_room", {
      roomId: room.id,
      playerName: "Carol",
      playerId: SECRET_S,
    });
    const { role: specRole, room: specRoom } = await specP;
    assert.equal(specRole, "spectator");
    assert.equal(specRoom.view.mySecret, null);

    // Wrong guess by Alice -> rejected, Room Core saves state & schedules 120ms penalty timer!
    const rejWrongP = waitEvent(a, "game_move_rejected");
    const unblockedAP = waitEvent(a, "game_state_updated");
    const unblockedBP = waitEvent(b, "game_state_updated");
    a.emit("game_move", { round: 1, guess: 999 });
    const rejWrong = await rejWrongP;
    assert.equal(rejWrong.reason, "wrong_move");
    assert.equal(rejWrong.view.isBlocked, true);
    assert.ok(rejWrong.view.blockedUntil > Date.now());

    // Wait for Room Core timer to fire onTimeout and unblock Alice automatically
    const [unblocked] = await Promise.all([unblockedAP, unblockedBP]);
    assert.equal(unblocked.event.type, "penalty_expired");
    assert.deepEqual(unblocked.event.playerIds, [aliceId]);
    assert.equal(unblocked.view.isBlocked, false);

    // Simultaneous moves for round 1: Alice wins round 1 -> round 2; Bob's round 1 arrives late -> stale_round
    const win1AP = waitEvent(a, "game_state_updated");
    const win1BP = waitEvent(b, "game_state_updated");
    const staleBP = waitEvent(b, "game_move_rejected");
    a.emit("game_move", { round: 1, guess: 42 });
    b.emit("game_move", { round: 1, guess: 42 });
    const [win1A, win1B, staleB] = await Promise.all([win1AP, win1BP, staleBP]);

    assert.equal(win1A.event.type, "round_won");
    assert.equal(win1A.view.round, 2);
    assert.equal(win1B.view.round, 2);
    assert.equal(staleB.reason, "stale_round");
    assert.equal(staleB.view.isBlocked, false);

    // Bob wins round 2 -> isOver becomes true -> game_over with results (excluding spectator Carol)
    const overAP = waitEvent(a, "game_over");
    const overBP = waitEvent(b, "game_over");
    b.emit("game_move", { round: 2, guess: 42 });
    const [overA, overB] = await Promise.all([overAP, overBP]);
    assert.equal(overA.gameId, "tiny-duel");
    assert.equal(overB.gameId, "tiny-duel");
    assert.equal(overA.results.length, 2);
    assert.equal(
      overA.results.some((r) => r.name === "Carol"),
      false,
    );

    // Verify ZERO secret reconnect tokens leaked in ANY payload
    for (const { ev, raw } of receivedPayloads) {
      assert.equal(raw.includes(SECRET_A), false, `SECRET_A leaked in ${ev}`);
      assert.equal(raw.includes(SECRET_B), false, `SECRET_B leaked in ${ev}`);
      assert.equal(raw.includes(SECRET_S), false, `SECRET_S leaked in ${ev}`);
    }
  });

  it("enforces minPlayers on start_game, preserves playing state on temporary disconnect, and ends game on eviction below minPlayers", async () => {
    const a = await connect();
    const b = await connect();
    const spec = await connect();

    const crP = waitEvent(a, "room_joined");
    a.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "Alice",
      playerId: "mp-a",
    });
    const { room } = await crP;

    // With only 1 player, start_game must be ignored
    let startedEarly = false;
    a.once("game_started", () => {
      startedEarly = true;
    });
    a.emit("start_game");
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(startedEarly, false);

    // Join 2nd player and start
    const jrP = waitEvent(b, "room_joined");
    b.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: "mp-b",
    });
    await jrP;

    const stP = waitEvent(a, "game_started");
    a.emit("start_game");
    await stP;

    // Join spectator mid-game, then spectator leaves -> game MUST continue
    const spP = waitEvent(spec, "room_joined");
    spec.emit("join_room", {
      roomId: room.id,
      playerName: "Spec",
      playerId: "mp-s",
    });
    await spP;

    let endedOnSpecLeave = false;
    a.once("game_over", () => {
      endedOnSpecLeave = true;
    });
    const specLeftP = waitEvent(a, "room_updated");
    spec.emit("leave_room");
    await specLeftP;
    assert.equal(endedOnSpecLeave, false);

    // Bob disconnects temporarily (within 180ms reconnect window) -> game stays 'playing' & onPlayersChanged runs
    let endedOnDisconnect = false;
    a.once("game_over", () => {
      endedOnDisconnect = true;
    });
    const onPlayersChangedP = waitEvent(a, "game_state_updated");
    b.disconnect();
    const changed = await onPlayersChangedP;
    assert.equal(changed.event.type, "players_changed");
    assert.equal(endedOnDisconnect, false);

    // Bob reconnects within 180ms -> game still playing!
    const bRe = await connect();
    const reJoinP = waitEvent(bRe, "room_joined");
    bRe.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: "mp-b",
    });
    const { room: reRoom } = await reJoinP;
    assert.equal(reRoom.status, "playing");

    // Now Bob disconnects and does NOT reconnect -> after 180ms evictUser sees 1 < minPlayers(2) -> game_over!
    const overAfterTimeoutP = waitEvent(a, "game_over", 1500);
    bRe.disconnect();
    const overAfterTimeout = await overAfterTimeoutP;
    assert.equal(overAfterTimeout.gameId, "tiny-duel");
    assert.deepEqual(
      overAfterTimeout.results.map((r) => r.name),
      ["Alice"],
    );

    // Separate room: explicit leave_room drops active players below minPlayers immediately -> game_over
    const c1 = await connect();
    const c2 = await connect();
    const cr2P = waitEvent(c1, "room_joined");
    c1.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "P1",
      playerId: "mp-c1",
    });
    const { room: room2 } = await cr2P;

    const jr2P = waitEvent(c2, "room_joined");
    c2.emit("join_room", {
      roomId: room2.id,
      playerName: "P2",
      playerId: "mp-c2",
    });
    await jr2P;

    const st2P = waitEvent(c1, "game_started");
    c1.emit("start_game");
    await st2P;

    const immediateOverP = waitEvent(c1, "game_over");
    c2.emit("leave_room");
    const immediateOver = await immediateOverP;
    assert.equal(immediateOver.gameId, "tiny-duel");
    assert.deepEqual(
      immediateOver.results.map((r) => r.name),
      ["P1"],
    );
  });
});

describe("Room Core abuse protection", () => {
  let activeServers;

  beforeEach(() => {
    activeServers = [];
  });

  afterEach(async () => {
    for (const ctx of activeServers) {
      for (const c of ctx.clients) c.disconnect();
      ctx.core.close();
      await new Promise((resolve) => ctx.io.close(resolve));
    }
  });

  async function startCore(options = {}) {
    const clients = [];
    const httpServer = http.createServer();
    const io = new Server(httpServer);
    const core = attachRoomCore(io, {
      registry: { [tinyDuelGame.id]: tinyDuelGame },
      reconnectTimeoutMs: 200,
      cleanupIntervalMs: 60_000,
      logger: () => {},
      ...options,
    });
    await new Promise((resolve) => httpServer.listen(0, resolve));
    const { port } = httpServer.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const ctx = {
      httpServer,
      io,
      core,
      baseUrl,
      clients,
      async connect(connectOpts = {}) {
        const s = Client(baseUrl, {
          transports: ["websocket"],
          reconnection: false,
          ...connectOpts,
        });
        clients.push(s);
        await waitEvent(s, "connect");
        return s;
      },
    };
    activeServers.push(ctx);
    return ctx;
  }

  it("validates malformed payloads, playerName length/chars, oversized playerId, and preserves MainMenu -> GameRoom rejoin", async () => {
    const { core, connect } = await startCore();
    const c = await connect();

    // Null / primitive / array payloads must never crash the server
    for (const bad of [null, 123, "bad", []]) {
      const errP = waitEvent(c, "error");
      c.emit("create_room", bad);
      await errP;

      const errJP = waitEvent(c, "error");
      c.emit("join_room", bad);
      await errJP;

      c.emit("game_move", bad);
    }

    // Invalid player names: non-string, control chars, >20 chars
    for (const badName of [12345, "   ", "Bad\nName", "А".repeat(21)]) {
      const errP = waitEvent(c, "error");
      c.emit("create_room", {
        gameId: "tiny-duel",
        playerName: badName,
        playerId: "tok-1",
      });
      await errP;
    }
    assert.equal(core.rooms.size, 0);

    // Exact 20-char name succeeds; oversized playerId is safely ignored (stored as null)
    const crP = waitEvent(c, "room_joined");
    c.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "А".repeat(20),
      playerId: "z".repeat(500),
    });
    const { room } = await crP;
    assert.equal(core.rooms.size, 1);
    const createdRoom = core.rooms.get(room.id);
    assert.equal(createdRoom.users[0].reconnectToken, null);

    // Same socket immediately calling join_room for the same room (MainMenu -> GameRoom mount)
    // must NOT evict or duplicate the user even when reconnectToken is null.
    const rejoinP = waitEvent(c, "room_joined");
    c.emit("join_room", {
      roomId: room.id,
      playerName: "А".repeat(20),
      playerId: "z".repeat(500),
    });
    const rejoined = await rejoinP;
    assert.equal(rejoined.room.id, room.id);
    assert.equal(createdRoom.users.length, 1);
  });

  it("enforces maxConnectionsPerIp, blocks X-Forwarded-For spoofing when trustProxy=false, and cleans up on disconnect", async () => {
    const { core, baseUrl, clients, connect } = await startCore({
      maxConnectionsPerIp: 2,
      trustProxy: false,
    });

    const c1 = await connect();
    const c2 = await connect();
    assert.equal(core.connectionsByIp.get("127.0.0.1"), 2);

    // 3rd connection even with spoofed X-Forwarded-For must receive error & be disconnected
    const c3 = Client(baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: { "x-forwarded-for": "203.0.113.99" },
    });
    clients.push(c3);
    const errP = waitEvent(c3, "error");
    const discP = waitEvent(c3, "disconnect");
    const [err, reason] = await Promise.all([errP, discP]);
    assert.ok(err.message.includes("підключень"));
    assert.equal(reason, "io server disconnect");
    assert.equal(core.connectionsByIp.get("127.0.0.1"), 2);

    // Free one slot -> new connection succeeds
    c1.disconnect();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(core.connectionsByIp.get("127.0.0.1"), 1);

    const c4 = await connect();
    assert.equal(core.connectionsByIp.get("127.0.0.1"), 2);

    c2.disconnect();
    c4.disconnect();
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(core.connectionsByIp.size, 0);

    // With trustProxy=true, distinct X-Forwarded-For IPs get independent quotas
    const proxied = await startCore({
      maxConnectionsPerIp: 1,
      trustProxy: true,
    });
    const p1 = await proxied.connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.1, 10.0.0.1" },
    });
    const p2 = await proxied.connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.2" },
    });
    assert.equal(proxied.core.connectionsByIp.get("198.51.100.1"), 1);
    assert.equal(proxied.core.connectionsByIp.get("198.51.100.2"), 1);

    const p1Dup = Client(proxied.baseUrl, {
      transports: ["websocket"],
      reconnection: false,
      extraHeaders: { "x-forwarded-for": "198.51.100.1" },
    });
    proxied.clients.push(p1Dup);
    const dupErrP = waitEvent(p1Dup, "error");
    const dupDiscP = waitEvent(p1Dup, "disconnect");
    await Promise.all([dupErrP, dupDiscP]);
    assert.ok(p1.connected && p2.connected);
  });

  it("prevents single-socket orphan rooms and enforces maxRoomsPerIp, roomCreateRateLimit, and global maxRooms", async () => {
    let clock = 1_000_000;
    const { core, connect } = await startCore({
      trustProxy: true,
      now: () => clock,
      maxRooms: 3,
      maxRoomsPerIp: 2,
      roomCreateRateLimit: { max: 3, windowMs: 60_000 },
    });

    const ip1a = await connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.10" },
    });
    const ip1b = await connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.10" },
    });
    const ip1c = await connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.10" },
    });
    const ip2 = await connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.20" },
    });
    const ip3 = await connect({
      extraHeaders: { "x-forwarded-for": "198.51.100.30" },
    });

    // Same socket creating twice must clean up first empty room (no orphan leak)
    const r1P = waitEvent(ip1a, "room_joined");
    ip1a.emit("create_room", { gameId: "tiny-duel", playerName: "A1" });
    const { room: r1 } = await r1P;

    const r2P = waitEvent(ip1a, "room_joined");
    ip1a.emit("create_room", { gameId: "tiny-duel", playerName: "A1" });
    const { room: r2 } = await r2P;

    assert.notEqual(r1.id, r2.id);
    assert.equal(core.rooms.has(r1.id), false);
    assert.equal(core.rooms.size, 1);

    // 2nd active room from IP1 succeeds (3rd creation in window)
    const r3P = waitEvent(ip1b, "room_joined");
    ip1b.emit("create_room", { gameId: "tiny-duel", playerName: "A2" });
    await r3P;
    assert.equal(core.rooms.size, 2);

    // 3rd active room from IP1 hits maxRoomsPerIp (2)
    const perIpErrP = waitEvent(ip1c, "error");
    ip1c.emit("create_room", { gameId: "tiny-duel", playerName: "A3" });
    const perIpErr = await perIpErrP;
    assert.ok(perIpErr.message.includes("активних кімнат"));

    // IP2 creates room #3 (reaches global maxRooms = 3)
    const r4P = waitEvent(ip2, "room_joined");
    ip2.emit("create_room", { gameId: "tiny-duel", playerName: "B1" });
    await r4P;
    assert.equal(core.rooms.size, 3);

    // IP3 hits global maxRooms
    const globalErrP = waitEvent(ip3, "error");
    ip3.emit("create_room", { gameId: "tiny-duel", playerName: "C1" });
    const globalErr = await globalErrP;
    assert.ok(globalErr.message.includes("ліміту активних кімнат"));

    // IP1 vacates both rooms (activeRoomsForIp = 0), but already used 3/3 creations in 60s window
    ip1a.emit("leave_room");
    ip1b.emit("leave_room");
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(core.rooms.size, 1);

    const rateErrP = waitEvent(ip1c, "error");
    ip1c.emit("create_room", { gameId: "tiny-duel", playerName: "A3" });
    const rateErr = await rateErrP;
    assert.ok(rateErr.message.includes("поспіль"));

    // Advance virtual clock past 60s window -> IP1 can create again
    clock += 60_001;
    const afterWindowP = waitEvent(ip1c, "room_joined");
    ip1c.emit("create_room", { gameId: "tiny-duel", playerName: "A3" });
    await afterWindowP;
    assert.equal(core.rooms.size, 2);
  });

  it("enforces maxUsersPerRoom while still allowing disconnected players to reconnect", async () => {
    const { connect } = await startCore({ maxUsersPerRoom: 3 });

    const a = await connect();
    const b = await connect();
    const spec1 = await connect();
    const spec2 = await connect();

    const crP = waitEvent(a, "room_joined");
    a.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "Alice",
      playerId: "cap-a",
    });
    const { room } = await crP;

    const jbP = waitEvent(b, "room_joined");
    b.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: "cap-b",
    });
    await jbP;

    const stP = waitEvent(a, "game_started");
    a.emit("start_game");
    await stP;

    // 3rd user (spectator) fits
    const s1P = waitEvent(spec1, "room_joined");
    spec1.emit("join_room", {
      roomId: room.id,
      playerName: "Spec1",
      playerId: "cap-s1",
    });
    await s1P;

    // 4th user is rejected because room.users.length === maxUsersPerRoom (3)
    const fullErrP = waitEvent(spec2, "error");
    spec2.emit("join_room", {
      roomId: room.id,
      playerName: "Spec2",
      playerId: "cap-s2",
    });
    const fullErr = await fullErrP;
    assert.ok(fullErr.message.includes("переповнена"));

    // Bob disconnects temporarily (still holds slot, room.users.length === 3) and reconnects
    const updP = waitEvent(a, "room_updated");
    b.disconnect();
    await updP;

    const bRe = await connect();
    const reJoinP = waitEvent(bRe, "room_joined");
    bRe.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: "cap-b",
    });
    const rejoined = await reJoinP;
    assert.equal(rejoined.role, "player");
    assert.equal(rejoined.room.status, "playing");
  });

  it("rate-limits game_move floods silently without emitting error and resumes after window", async () => {
    let clock = 500_000;
    const { connect } = await startCore({
      now: () => clock,
      moveRateLimit: { max: 3, windowMs: 1_000 },
    });

    const a = await connect();
    const b = await connect();

    let errorEvents = 0;
    a.on("error", () => {
      errorEvents++;
    });

    const crP = waitEvent(a, "room_joined");
    a.emit("create_room", {
      gameId: "tiny-duel",
      playerName: "Alice",
      playerId: "rl-a",
    });
    const { room } = await crP;

    const jbP = waitEvent(b, "room_joined");
    b.emit("join_room", {
      roomId: room.id,
      playerName: "Bob",
      playerId: "rl-b",
    });
    await jbP;

    const stP = waitEvent(a, "game_started");
    a.emit("start_game");
    await stP;

    // Send 15 stale-round moves in a burst: only first 3 should be processed, 0 errors emitted
    let rejectedCount = 0;
    a.on("game_move_rejected", (p) => {
      if (p.reason === "stale_round") rejectedCount++;
    });

    for (let i = 0; i < 15; i++) {
      a.emit("game_move", { round: 99, guess: 42 });
    }
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(rejectedCount, 3);
    assert.equal(errorEvents, 0);

    // Advance virtual clock past 1s window -> next valid move is accepted immediately
    clock += 1_001;
    const winP = waitEvent(a, "game_state_updated");
    a.emit("game_move", { round: 1, guess: 42 });
    const win = await winP;
    assert.equal(win.event.type, "round_won");
    assert.equal(errorEvents, 0);
  });
});
