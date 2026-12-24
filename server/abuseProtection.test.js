"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  parsePositiveInt,
  isPlainObject,
  normalizeIp,
  getClientIp,
  validatePlayerName,
  validateRoomId,
  sanitizeGameId,
  sanitizeReconnectToken,
  createSlidingWindowLimiter,
} = require("./abuseProtection");

describe("abuseProtection helpers", () => {
  it("parsePositiveInt returns positive integers and falls back otherwise", () => {
    assert.equal(parsePositiveInt("12", 5), 12);
    assert.equal(parsePositiveInt(42, 5), 42);
    assert.equal(parsePositiveInt("0", 5), 5);
    assert.equal(parsePositiveInt("-3", 5), 5);
    assert.equal(parsePositiveInt("1.5", 5), 5);
    assert.equal(parsePositiveInt("abc", 5), 5);
    assert.equal(parsePositiveInt("", 5), 5);
    assert.equal(parsePositiveInt(undefined, 5), 5);
    assert.equal(parsePositiveInt(null, 5), 5);
  });

  it("isPlainObject distinguishes plain objects from null, arrays, and primitives", () => {
    assert.equal(isPlainObject({}), true);
    assert.equal(isPlainObject({ a: 1 }), true);
    assert.equal(isPlainObject(null), false);
    assert.equal(isPlainObject(undefined), false);
    assert.equal(isPlainObject([]), false);
    assert.equal(isPlainObject("str"), false);
    assert.equal(isPlainObject(123), false);
  });

  it("validatePlayerName rejects non-strings, empty strings, control chars, and names > 20 chars", () => {
    assert.equal(validatePlayerName(null).ok, false);
    assert.equal(validatePlayerName(12345).ok, false);
    assert.equal(validatePlayerName({}).ok, false);
    assert.equal(validatePlayerName("   ").ok, false);
    assert.equal(validatePlayerName("Bad\nName").ok, false);
    assert.equal(validatePlayerName("Bad\u0000Name").ok, false);
    assert.equal(validatePlayerName("\x1b[31mRed").ok, false);

    const ok20 = validatePlayerName("  " + "А".repeat(20) + "  ");
    assert.equal(ok20.ok, true);
    assert.equal(ok20.name, "А".repeat(20));

    const tooLong = validatePlayerName("А".repeat(21));
    assert.equal(tooLong.ok, false);
    assert.ok(tooLong.message.includes("20"));
  });

  it("validateRoomId normalizes valid codes and rejects malformed ones", () => {
    assert.deepEqual(validateRoomId(" ab23c "), { ok: true, roomId: "AB23C" });
    assert.equal(validateRoomId(null).ok, false);
    assert.equal(validateRoomId(12345).ok, false);
    assert.equal(validateRoomId("   ").ok, false);
    assert.equal(validateRoomId("AB\nCD").ok, false);
    assert.equal(validateRoomId("A".repeat(11)).ok, false);
  });

  it("sanitizeGameId validates length/control chars and caps safeLabel", () => {
    assert.deepEqual(sanitizeGameId("set"), {
      valid: true,
      gameId: "set",
      safeLabel: "set",
    });

    const longBad = sanitizeGameId("x".repeat(100));
    assert.equal(longBad.valid, false);
    assert.equal(longBad.gameId, null);
    assert.equal(longBad.safeLabel.length, 32);

    const ctrl = sanitizeGameId("bad\nid\u0000");
    assert.equal(ctrl.valid, false);
    assert.equal(ctrl.safeLabel, "badid");

    assert.deepEqual(sanitizeGameId(999), {
      valid: false,
      gameId: null,
      safeLabel: "",
    });
  });

  it("sanitizeReconnectToken preserves valid tokens and discards invalid or oversized ones", () => {
    assert.equal(
      sanitizeReconnectToken("  550e8400-e29b-41d4-a716-446655440000  "),
      "550e8400-e29b-41d4-a716-446655440000",
    );
    assert.equal(sanitizeReconnectToken(null), null);
    assert.equal(sanitizeReconnectToken(123), null);
    assert.equal(sanitizeReconnectToken("   "), null);
    assert.equal(sanitizeReconnectToken("tok\nen"), null);
    assert.equal(sanitizeReconnectToken("a".repeat(129)), null);
    assert.equal(sanitizeReconnectToken("a".repeat(128)), "a".repeat(128));
  });

  it("normalizeIp and getClientIp normalize IPv4-mapped IPv6 and ignore X-Forwarded-For unless trustProxy is true", () => {
    assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
    assert.equal(normalizeIp("::FFFF:10.0.0.2"), "10.0.0.2");
    assert.equal(normalizeIp("a".repeat(100)), "unknown");
    assert.equal(normalizeIp("1.2.3.4\n"), "unknown");

    const mockSocket = {
      handshake: {
        address: "::ffff:127.0.0.1",
        headers: {
          "x-forwarded-for": "203.0.113.5, 10.0.0.1",
        },
      },
    };

    assert.equal(getClientIp(mockSocket, false), "127.0.0.1");
    assert.equal(getClientIp(mockSocket, true), "203.0.113.5");
  });

  it("createSlidingWindowLimiter enforces window limits, bounds memory, and supports prune/delete", () => {
    let clock = 10_000;
    const limiter = createSlidingWindowLimiter({
      max: 3,
      windowMs: 1_000,
      now: () => clock,
    });

    assert.equal(limiter.consume("k1"), true);
    assert.equal(limiter.consume("k1"), true);
    assert.equal(limiter.consume("k1"), true);
    for (let i = 0; i < 500; i++) {
      assert.equal(limiter.consume("k1"), false);
    }
    assert.equal(limiter.size, 1);

    // Still inside window
    clock += 999;
    assert.equal(limiter.consume("k1"), false);

    // Past window: recovers
    clock += 2;
    assert.equal(limiter.consume("k1"), true);

    // Prune removes expired buckets
    limiter.consume("k2");
    assert.equal(limiter.size, 2);
    clock += 2_000;
    limiter.prune();
    assert.equal(limiter.size, 0);

    // Delete removes immediately
    limiter.consume("k3");
    assert.equal(limiter.size, 1);
    limiter.delete("k3");
    assert.equal(limiter.size, 0);
  });
});
