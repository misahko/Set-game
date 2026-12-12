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
