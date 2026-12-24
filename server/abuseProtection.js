"use strict";

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F-\u009F]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_GLOBAL_RE = /[\u0000-\u001F\u007F-\u009F]/g;

const ABUSE_DEFAULTS = Object.freeze({
  MAX_CONNECTIONS_PER_IP: 12,
  MAX_ROOMS: 500,
  MAX_ROOMS_PER_IP: 3,
  MAX_USERS_PER_ROOM: 16,
  MAX_PLAYER_NAME_LENGTH: 20,
  MAX_ROOM_ID_LENGTH: 10,
  MAX_GAME_ID_LENGTH: 32,
  MAX_RECONNECT_TOKEN_LENGTH: 128,
  MAX_WS_BUFFER_BYTES: 16 * 1024,
  ROOM_CREATE_RATE_LIMIT: Object.freeze({ max: 5, windowMs: 60_000 }),
  MOVE_RATE_LIMIT: Object.freeze({ max: 8, windowMs: 1_000 }),
  LOBBY_RATE_LIMIT: Object.freeze({ max: 20, windowMs: 5_000 }),
});

function parsePositiveInt(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasControlChars(str) {
  return CONTROL_CHARS_RE.test(str);
}

function normalizeIp(rawIp) {
  if (typeof rawIp !== "string" || hasControlChars(rawIp)) return "unknown";
  let ip = rawIp.trim();
  if (!ip || ip.length > 64) return "unknown";
  if (ip.toLowerCase().startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  return ip || "unknown";
}

function getClientIp(socket, trustProxy = false) {
  let candidate = null;
  if (trustProxy === true) {
    const forwarded = socket?.handshake?.headers?.["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.trim().length > 0) {
      candidate = forwarded.split(",")[0].trim();
    }
  }
  if (!candidate) {
    candidate =
      socket?.handshake?.address || socket?.conn?.remoteAddress || "unknown";
  }
  return normalizeIp(candidate);
}

function validatePlayerName(
  rawName,
  maxLength = ABUSE_DEFAULTS.MAX_PLAYER_NAME_LENGTH,
) {
  if (typeof rawName !== "string") {
    return { ok: false, message: "Вкажи своє ім'я." };
  }
  if (hasControlChars(rawName)) {
    return { ok: false, message: "Ім'я містить недопустимі символи." };
  }
  const name = rawName.trim();
  if (name.length === 0) {
    return { ok: false, message: "Вкажи своє ім'я." };
  }
  if (name.length > maxLength) {
    return {
      ok: false,
      message: `Ім'я не може перевищувати ${maxLength} символів.`,
    };
  }
  return { ok: true, name };
}

function validateRoomId(
  rawRoomId,
  maxLength = ABUSE_DEFAULTS.MAX_ROOM_ID_LENGTH,
) {
  if (typeof rawRoomId !== "string" || hasControlChars(rawRoomId)) {
    return { ok: false, message: "Некоректний код кімнати." };
  }
  const roomId = rawRoomId.trim().toUpperCase();
  if (!roomId || roomId.length > maxLength) {
    return { ok: false, message: "Некоректний код кімнати." };
  }
  return { ok: true, roomId };
}

function sanitizeGameId(
  rawGameId,
  maxLength = ABUSE_DEFAULTS.MAX_GAME_ID_LENGTH,
) {
  const valid =
    typeof rawGameId === "string" &&
    rawGameId.length > 0 &&
    rawGameId.length <= maxLength &&
    !hasControlChars(rawGameId);
  const safeLabel =
    typeof rawGameId === "string"
      ? rawGameId.replace(CONTROL_CHARS_GLOBAL_RE, "").slice(0, maxLength)
      : "";
  return {
    valid,
    gameId: valid ? rawGameId : null,
    safeLabel,
  };
}

function sanitizeReconnectToken(
  rawToken,
  maxLength = ABUSE_DEFAULTS.MAX_RECONNECT_TOKEN_LENGTH,
) {
  if (typeof rawToken !== "string" || hasControlChars(rawToken)) {
    return null;
  }
  const token = rawToken.trim();
  if (token.length === 0 || token.length > maxLength) {
    return null;
  }
  return token;
}

/**
 * Memory-bounded sliding-window rate limiter.
 * Stores at most `max` timestamps per key even under unbounded flood traffic.
 */
function createSlidingWindowLimiter({ max, windowMs, now = Date.now }) {
  const buckets = new Map();

  function consume(key) {
    if (!Number.isFinite(max)) return true;
    if (max <= 0) return false;

    const current = now();
    const cutoff = current - windowMs;
    let timestamps = buckets.get(key);

    if (timestamps) {
      while (timestamps.length > 0 && timestamps[0] <= cutoff) {
        timestamps.shift();
      }
      if (timestamps.length >= max) {
        return false;
      }
      timestamps.push(current);
      return true;
    }

    buckets.set(key, [current]);
    return true;
  }

  function remove(key) {
    buckets.delete(key);
  }

  function prune() {
    const cutoff = now() - windowMs;
    for (const [key, timestamps] of buckets) {
      if (
        timestamps.length === 0 ||
        timestamps[timestamps.length - 1] <= cutoff
      ) {
        buckets.delete(key);
      }
    }
  }

  function clear() {
    buckets.clear();
  }

  return {
    consume,
    delete: remove,
    prune,
    clear,
    get size() {
      return buckets.size;
    },
  };
}

module.exports = {
  ABUSE_DEFAULTS,
  parsePositiveInt,
  isPlainObject,
  hasControlChars,
  normalizeIp,
  getClientIp,
  validatePlayerName,
  validateRoomId,
  sanitizeGameId,
  sanitizeReconnectToken,
  createSlidingWindowLimiter,
};
