import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SYMBOLS,
  SYMBOL_COUNT,
  getSymbolName,
  getSymbolUrl,
} from './symbols.js'
import {
  DOBBLE_ORDER,
  SYMBOLS_PER_CARD,
  DOBBLE_DECK_SIZE,
  createDobbleDeck,
  shuffleDobbleDeck,
  generateDobbleDeck,
  findCommonSymbol,
} from './deck.js'
import {
  CENTER_CARD_DIAMETER_360,
  MIN_HIT_ZONE_PX,
  SYMBOL_RADII,
  computeCardLayout,
} from './layout.js'
import { DEFAULT_PENALTY_MS, dobbleGameModule } from './module.js'
import { getGameModule, listGames } from '../registry.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ICONS_DIR = path.resolve(__dirname, '../../../client/public/dobble-icons')

function createSeededRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

describe('Dobble symbols and SVG icon assets', () => {
  it('defines 57 unique lowercase symbol names', () => {
    assert.equal(SYMBOLS.length, 57)
    assert.equal(SYMBOL_COUNT, 57)

    const unique = new Set(SYMBOLS)
    assert.equal(unique.size, 57)

    for (const name of SYMBOLS) {
      assert.equal(typeof name, 'string')
      assert.match(name, /^[a-z0-9-]+$/)
    }
  })

  it('has all 57 valid SVG icon files and no stray files in client/public/dobble-icons', () => {
    const entries = fs.readdirSync(ICONS_DIR).sort()
    const expected = SYMBOLS.map((name) => `${name}.svg`).sort()

    assert.deepEqual(entries, expected)

    for (const name of SYMBOLS) {
      const filePath = path.join(ICONS_DIR, `${name}.svg`)
      const content = fs.readFileSync(filePath, 'utf8')
      assert.ok(content.length > 0, `${name}.svg should not be empty`)
      assert.ok(content.includes('<svg'), `${name}.svg should contain <svg`)
    }
  })

  it('maps symbolId to symbol name and icon URL safely', () => {
    assert.equal(getSymbolName(0), 'dog')
    assert.equal(getSymbolName(56), 'heart')
    assert.equal(getSymbolUrl(0), '/dobble-icons/dog.svg')
    assert.equal(getSymbolUrl(56), '/dobble-icons/heart.svg')

    assert.equal(getSymbolName(-1), null)
    assert.equal(getSymbolName(57), null)
    assert.equal(getSymbolName(1.5), null)
    assert.equal(getSymbolName('0'), null)
    assert.equal(getSymbolUrl(-1), null)
    assert.equal(getSymbolUrl(57), null)
  })
})

describe('Dobble projective plane PG(2, 7) deck', () => {
  it('generates 57 cards with 8 distinct symbols each and exactly 1 shared symbol per pair', () => {
    const deck = createDobbleDeck()
    assert.equal(DOBBLE_ORDER, 7)
    assert.equal(SYMBOLS_PER_CARD, 8)
    assert.equal(DOBBLE_DECK_SIZE, 57)
    assert.equal(deck.length, 57)

    const symbolCounts = new Map()
    const cardIds = new Set()

    for (const card of deck) {
      cardIds.add(card.id)
      assert.equal(card.symbols.length, 8)

      const distinct = new Set(card.symbols)
      assert.equal(distinct.size, 8, `card ${card.id} must have 8 distinct symbols`)

      for (const sym of card.symbols) {
        assert.ok(Number.isInteger(sym) && sym >= 0 && sym < 57)
        symbolCounts.set(sym, (symbolCounts.get(sym) ?? 0) + 1)
      }
    }

    assert.equal(cardIds.size, 57)
    assert.equal(symbolCounts.size, 57)
    for (let sym = 0; sym < 57; sym++) {
      assert.equal(symbolCounts.get(sym), 8, `symbol ${sym} should appear on 8 cards`)
    }

    // Check all C(57, 2) = 1596 pairs
    let checkedPairs = 0
    for (let i = 0; i < deck.length; i++) {
      const setA = new Set(deck[i].symbols)
      for (let j = i + 1; j < deck.length; j++) {
        const shared = deck[j].symbols.filter((sym) => setA.has(sym))
        assert.equal(
          shared.length,
          1,
          `cards ${deck[i].id} and ${deck[j].id} must share exactly 1 symbol`,
        )
        assert.equal(findCommonSymbol(deck[i], deck[j]), shared[0])
        checkedPairs++
      }
    }
    assert.equal(checkedPairs, (57 * 56) / 2)
  })

  it('shuffles without mutating input and preserves deck validity', () => {
    const canonical = createDobbleDeck()
    const snapshot = structuredClone(canonical)
    const shuffled = shuffleDobbleDeck(canonical, createSeededRng(42))

    assert.deepEqual(canonical, snapshot)
    assert.equal(shuffled.length, 57)
    assert.notDeepEqual(
      shuffled.map((c) => c.id),
      canonical.map((c) => c.id),
    )

    const generated = generateDobbleDeck(createSeededRng(99))
    assert.equal(generated.length, 57)
    assert.equal(new Set(generated.map((c) => c.id)).size, 57)
  })
})

describe('Dobble seeded card layout', () => {
  const deck = createDobbleDeck()
  const seeds = [1, 7, 42, 1337, 99991, 202604, 777777, 1234567, 9876543, 0xabcdef01]

  it('is pure and deterministic for (layoutSeed, card) and changes across seeds', () => {
    const card = deck[10]
    const first = computeCardLayout(42, card)
    const second = computeCardLayout(42, card)
    const otherSeed = computeCardLayout(999, card)

    assert.deepEqual(first, second)
    assert.notDeepEqual(first, otherSeed)

    // Independent of deck order
    const shuffled = generateDobbleDeck(createSeededRng(555))
    const sameCardFromShuffled = shuffled.find((c) => c.id === card.id)
    assert.deepEqual(computeCardLayout(42, sameCardFromShuffled), first)
  })

  it('has large, medium, and small symbols (~2x ratio) and size does not depend on symbolId', () => {
    const minR = Math.min(...SYMBOL_RADII)
    const maxR = Math.max(...SYMBOL_RADII)
    assert.ok(maxR / minR >= 1.9 && maxR / minR <= 2.1, `max/min=${maxR / minR}`)

    // Track sizes received by symbol 0 across different cards & seeds
    const cardsWithSym0 = deck.filter((c) => c.symbols.includes(0))
    const seenRadii = new Set()
    for (const seed of seeds) {
      for (const card of cardsWithSym0) {
        const layout = computeCardLayout(seed, card)
        const item = layout.find((it) => it.symbolId === 0)
        assert.ok(item)
        seenRadii.add(item.r)
      }
    }
    // Symbol 0 should receive small, medium, and large sizes across cards/seeds
    assert.ok(seenRadii.has(SYMBOL_RADII[0]), 'symbol 0 should appear in large tier')
    assert.ok(seenRadii.has(SYMBOL_RADII[3]), 'symbol 0 should appear in medium tier')
    assert.ok(
      seenRadii.has(SYMBOL_RADII[SYMBOL_RADII.length - 1]),
      'symbol 0 should appear in small tier',
    )
  })

  it('keeps all 8 symbols non-overlapping and inside the circle across all 57 cards and multiple seeds', () => {
    for (const seed of seeds) {
      for (const card of deck) {
        const layout = computeCardLayout(seed, card)
        assert.equal(layout.length, 8)
        assert.deepEqual(
          [...layout.map((i) => i.symbolId)].sort((a, b) => a - b),
          [...card.symbols].sort((a, b) => a - b),
        )

        for (let i = 0; i < layout.length; i++) {
          const a = layout[i]
          assert.ok(a.rotationDeg >= 0 && a.rotationDeg < 360)
          assert.ok(
            Math.hypot(a.x, a.y) + a.r <= 1.0,
            `seed=${seed} card=${card.id} sym=${a.symbolId} exits circle`,
          )

          for (let j = i + 1; j < layout.length; j++) {
            const b = layout[j]
            const dist = Math.hypot(b.x - a.x, b.y - a.y)
            assert.ok(
              dist >= a.r + b.r,
              `seed=${seed} card=${card.id} visual overlap between ${a.symbolId} and ${b.symbolId}`,
            )
          }
        }
      }
    }
  })

  it('guarantees non-overlapping >= 44x44 px hit zones on a 360 px screen for all 57 cards and multiple seeds', () => {
    const D = CENTER_CARD_DIAMETER_360
    const R = D / 2
    assert.ok(D <= 360, 'central card diameter must fit within 360 px screen')

    for (const seed of seeds) {
      for (const card of deck) {
        const layout = computeCardLayout(seed, card)
        const boxes = layout.map((item) => {
          const cx = (1 + item.x) * R
          const cy = (1 + item.y) * R
          const size = item.hitSizeRatio * D
          return {
            symbolId: item.symbolId,
            cx,
            cy,
            size,
            half: size / 2,
          }
        })

        for (let i = 0; i < boxes.length; i++) {
          const a = boxes[i]
          assert.ok(
            a.size >= MIN_HIT_ZONE_PX,
            `seed=${seed} card=${card.id} sym=${a.symbolId} hit size ${a.size.toFixed(2)} < ${MIN_HIT_ZONE_PX}`,
          )

          // Circular hit zone stays inside the card circle
          const distFromCenter = Math.hypot(a.cx - R, a.cy - R)
          assert.ok(
            distFromCenter + a.half <= R,
            `seed=${seed} card=${card.id} sym=${a.symbolId} hit circle exits card`,
          )

          for (let j = i + 1; j < boxes.length; j++) {
            const b = boxes[j]
            const dx = Math.abs(b.cx - a.cx)
            const dy = Math.abs(b.cy - a.cy)

            // 1. Axis-aligned rendered button hit boxes (>= 44x44 px) must not intersect
            const boxesSeparate = dx >= a.half + b.half || dy >= a.half + b.half
            assert.ok(
              boxesSeparate,
              `seed=${seed} card=${card.id} button hit boxes overlap for ${a.symbolId} & ${b.symbolId} (dx=${dx.toFixed(2)}, dy=${dy.toFixed(2)})`,
            )

            // 2. Axis-aligned 44x44 px zones centered at each symbol must not intersect
            const min44Separate = dx >= MIN_HIT_ZONE_PX || dy >= MIN_HIT_ZONE_PX
            assert.ok(
              min44Separate,
              `seed=${seed} card=${card.id} 44x44 hit zones overlap for ${a.symbolId} & ${b.symbolId}`,
            )

            // 3. Circular hit zones must not intersect
            const centerDist = Math.hypot(b.cx - a.cx, b.cy - a.cy)
            assert.ok(
              centerDist >= a.half + b.half,
              `seed=${seed} card=${card.id} circular hit zones overlap for ${a.symbolId} & ${b.symbolId}`,
            )
          }
        }
      }
    }
  })
})

describe('dobbleGameModule contract and rules', () => {
  const twoPlayers = [
    { id: 'p_a', name: 'Alice', role: 'admin', online: true },
    { id: 'p_b', name: 'Bob', role: 'player', online: true },
  ]

  const threePlayers = [
    { id: 'p_a', name: 'Alice', role: 'admin', online: true },
    { id: 'p_b', name: 'Bob', role: 'player', online: true },
    { id: 'p_c', name: 'Carol', role: 'player', online: true },
  ]

  it('registers Dobble in shared game registry with minPlayers=2 and maxPlayers=4', () => {
    const mod = getGameModule('dobble')
    assert.equal(mod, dobbleGameModule)
    assert.equal(mod.minPlayers, 2)
    assert.equal(mod.maxPlayers, 4)
    assert.ok(Array.isArray(mod.howToPlay) && mod.howToPlay.length >= 3)

    const ids = listGames().map((g) => g.id)
    assert.ok(ids.includes('set'))
    assert.ok(ids.includes('dobble'))
  })

  it('keeps getView private per viewer, exposes blockedMsLeft from ctx.now, and leaks no private data in events', () => {
    const t0 = 10_000
    const state = dobbleGameModule.init({
      players: twoPlayers,
      now: t0,
      rng: createSeededRng(101),
      config: { layoutSeed: 555 },
    })

    assert.equal(state.round, 1)
    assert.equal(state.layoutSeed, 555)
    assert.equal(state.drawPile.length, 54) // 57 - 2 player cards - 1 centerCard

    const viewA = dobbleGameModule.getView(
      state,
      { id: 'p_a', role: 'admin' },
      { players: twoPlayers, now: t0 },
    )
    const viewB = dobbleGameModule.getView(
      state,
      { id: 'p_b', role: 'player' },
      { players: twoPlayers, now: t0 },
    )
    const viewSpec = dobbleGameModule.getView(
      state,
      { id: 'p_spec', role: 'spectator' },
      { players: twoPlayers, now: t0 },
    )

    // Own card vs opponent card isolation
    assert.deepEqual(viewA.myCard, state.playerCards.p_a)
    assert.deepEqual(viewB.myCard, state.playerCards.p_b)
    assert.notEqual(viewA.myCard.id, viewB.myCard.id)
    assert.equal(viewSpec.myCard, null)

    // Same public center card & remaining count
    assert.deepEqual(viewA.centerCard, state.centerCard)
    assert.deepEqual(viewB.centerCard, state.centerCard)
    assert.deepEqual(viewSpec.centerCard, state.centerCard)
    assert.equal(viewA.remainingCount, 55)
    assert.equal(viewSpec.remainingCount, 55)
    assert.equal(viewA.blockedMsLeft, 0)
    assert.equal(viewA.isBlocked, false)

    // Must not expose drawPile, playerCards, or raw blockedUntil timestamps
    for (const v of [viewA, viewB, viewSpec]) {
      assert.equal('drawPile' in v, false)
      assert.equal('playerCards' in v, false)
      assert.equal('blockedUntil' in v, false)
    }

    // Check accepted move event has no private cards
    const match = findCommonSymbol(state.centerCard, state.playerCards.p_a)
    const res = dobbleGameModule.applyMove(
      state,
      { round: 1, symbolId: match },
      { playerId: 'p_a', players: twoPlayers, now: t0 + 100 },
    )
    assert.equal(res.status, 'accepted')
    assert.deepEqual(res.event, {
      type: 'card_claimed',
      playerId: 'p_a',
      playerName: 'Alice',
      symbolId: match,
      round: 1,
    })
    assert.equal('myCard' in res.event, false)
    assert.equal('drawPile' in res.event, false)
  })

  it('rejects stale_round without penalty', () => {
    const t0 = 20_000
    const state = dobbleGameModule.init({
      players: twoPlayers,
      now: t0,
      rng: createSeededRng(202),
    })

    const matchA = findCommonSymbol(state.centerCard, state.playerCards.p_a)
    const matchB = findCommonSymbol(state.centerCard, state.playerCards.p_b)

    const first = dobbleGameModule.applyMove(
      state,
      { round: 1, symbolId: matchA },
      { playerId: 'p_a', players: twoPlayers, now: t0 + 50 },
    )
    assert.equal(first.status, 'accepted')
    assert.equal(first.state.round, 2)

    // Bob's late move from round 1 arrives after Alice won round 1
    const late = dobbleGameModule.applyMove(
      first.state,
      { round: 1, symbolId: matchB },
      { playerId: 'p_b', players: twoPlayers, now: t0 + 60 },
    )
    assert.equal(late.status, 'rejected')
    assert.equal(late.reason, 'stale_round')
    assert.equal(late.broadcast, false)
    assert.equal(late.state, first.state)

    const viewB = dobbleGameModule.getView(
      late.state,
      { id: 'p_b', role: 'player' },
      { players: twoPlayers, now: t0 + 60 },
    )
    assert.equal(viewB.isBlocked, false)
    assert.equal(viewB.blockedMsLeft, 0)
  })

  it('ignores symbolId not on central card and malformed moves without mutating state or crashing', () => {
    const t0 = 30_000
    const state = dobbleGameModule.init({
      players: twoPlayers,
      now: t0,
      rng: createSeededRng(303),
    })
    const snapshot = structuredClone(state)

    // Find a symbol that is NOT on the current central card
    const notOnCenter = Array.from({ length: SYMBOL_COUNT }, (_, i) => i).find(
      (id) => !state.centerCard.symbols.includes(id),
    )
    assert.ok(Number.isInteger(notOnCenter))

    const invalidMoves = [
      { round: 1, symbolId: notOnCenter },
      { round: 1, symbolId: -1 },
      { round: 1, symbolId: 57 },
      { round: 1, symbolId: 1.5 },
      { round: 1, symbolId: '5' },
      { round: 1 },
      { symbolId: state.centerCard.symbols[0] },
      { round: 0, symbolId: state.centerCard.symbols[0] },
      { round: '1', symbolId: state.centerCard.symbols[0] },
      null,
      undefined,
      42,
      'invalid',
      [],
    ]

    for (const badMove of invalidMoves) {
      const res = dobbleGameModule.applyMove(state, badMove, {
        playerId: 'p_a',
        players: twoPlayers,
        now: t0 + 100,
      })
      assert.equal(res.status, 'ignored', `expected ignored for ${JSON.stringify(badMove)}`)
    }

    // Spectator move is also ignored
    const specRes = dobbleGameModule.applyMove(
      state,
      { round: 1, symbolId: state.centerCard.symbols[0] },
      {
        playerId: 'p_spec',
        players: [...twoPlayers, { id: 'p_spec', name: 'Spec', role: 'spectator' }],
        now: t0 + 100,
      },
    )
    assert.equal(specRes.status, 'ignored')

    assert.deepEqual(state, snapshot)
  })

  it('blocks only the offending player for 3 seconds on wrong symbol, reports blockedMsLeft via ctx.now, and unblocks on timeout', () => {
    const t0 = 40_000
    const state = dobbleGameModule.init({
      players: twoPlayers,
      now: t0,
      rng: createSeededRng(404),
    })

    const matchA = findCommonSymbol(state.centerCard, state.playerCards.p_a)
    const wrongForA = state.centerCard.symbols.find((s) => s !== matchA)
    assert.ok(Number.isInteger(wrongForA))

    const wrongRes = dobbleGameModule.applyMove(
      state,
      { round: 1, symbolId: wrongForA },
      { playerId: 'p_a', players: twoPlayers, now: t0 },
    )
    assert.equal(wrongRes.status, 'rejected')
    assert.equal(wrongRes.reason, 'wrong_move')
    assert.equal(wrongRes.broadcast, false)
    assert.equal(
      dobbleGameModule.getTimerDeadline(wrongRes.state),
      t0 + DEFAULT_PENALTY_MS,
    )

    // Mid-block check with ctx.now
    const viewAMid = dobbleGameModule.getView(
      wrongRes.state,
      { id: 'p_a', role: 'admin' },
      { players: twoPlayers, now: t0 + 1200 },
    )
    assert.equal(viewAMid.isBlocked, true)
    assert.equal(viewAMid.blockedMsLeft, 1800)

    // Bob is NOT blocked
    const viewBMid = dobbleGameModule.getView(
      wrongRes.state,
      { id: 'p_b', role: 'player' },
      { players: twoPlayers, now: t0 + 1200 },
    )
    assert.equal(viewBMid.isBlocked, false)
    assert.equal(viewBMid.blockedMsLeft, 0)

    // Alice's move during block is ignored (even if correct)
    const duringBlock = dobbleGameModule.applyMove(
      wrongRes.state,
      { round: 1, symbolId: matchA },
      { playerId: 'p_a', players: twoPlayers, now: t0 + 1500 },
    )
    assert.equal(duringBlock.status, 'ignored')

    // Bob can still claim the central card while Alice is blocked; Alice stays blocked until her 3s ends
    const matchB = findCommonSymbol(
      wrongRes.state.centerCard,
      wrongRes.state.playerCards.p_b,
    )
    const bobClaim = dobbleGameModule.applyMove(
      wrongRes.state,
      { round: 1, symbolId: matchB },
      { playerId: 'p_b', players: twoPlayers, now: t0 + 1600 },
    )
    assert.equal(bobClaim.status, 'accepted')
    assert.equal(bobClaim.state.scores.p_b, 1)
    assert.equal(
      dobbleGameModule.getView(
        bobClaim.state,
        { id: 'p_a', role: 'admin' },
        { players: twoPlayers, now: t0 + 1600 },
      ).blockedMsLeft,
      1400,
    )

    // Early timeout does not unblock Alice
    const earlyTimeout = dobbleGameModule.onTimeout(bobClaim.state, {
      now: t0 + 2500,
    })
    assert.equal(earlyTimeout.changed, false)

    // Timeout at t0 + 3000 unblocks Alice
    const expiredTimeout = dobbleGameModule.onTimeout(bobClaim.state, {
      now: t0 + DEFAULT_PENALTY_MS,
    })
    assert.equal(expiredTimeout.changed, true)
    assert.deepEqual(expiredTimeout.event, { type: 'penalty_expired' })
    assert.equal(dobbleGameModule.getTimerDeadline(expiredTimeout.state), null)
    assert.equal(
      dobbleGameModule.getView(
        expiredTimeout.state,
        { id: 'p_a', role: 'admin' },
        { players: twoPlayers, now: t0 + DEFAULT_PENALTY_MS },
      ).blockedMsLeft,
      0,
    )
  })

  it('finishes when central stack is empty and computes single-winner and tied shared ranks', () => {
    // 1. Two-player full 55-card game (28 vs 27 -> single winner)
    let state = dobbleGameModule.init({
      players: twoPlayers,
      now: 1000,
      rng: createSeededRng(505),
    })

    let now = 2000
    for (let turn = 0; turn < 55; turn++) {
      assert.equal(dobbleGameModule.isOver(state), false)
      const winnerId = turn % 2 === 0 ? 'p_a' : 'p_b'
      const match = findCommonSymbol(state.centerCard, state.playerCards[winnerId])
      const prevCenterId = state.centerCard.id

      const res = dobbleGameModule.applyMove(
        state,
        { round: state.round, symbolId: match },
        { playerId: winnerId, players: twoPlayers, now },
      )
      assert.equal(res.status, 'accepted')
      assert.equal(res.state.playerCards[winnerId].id, prevCenterId)
      state = res.state
      now += 100
    }

    assert.equal(dobbleGameModule.isOver(state), true)
    assert.equal(state.centerCard, null)
    assert.equal(state.drawPile.length, 0)
    assert.equal(dobbleGameModule.getTimerDeadline(state), null)

    const singleWinnerResults = dobbleGameModule.getResults(state, twoPlayers)
    assert.deepEqual(singleWinnerResults, [
      { id: 'p_a', name: 'Alice', score: 28, rank: 1 },
      { id: 'p_b', name: 'Bob', score: 27, rank: 2 },
    ])

    // 2. Three-player full 54-card game (27 vs 27 vs 0 -> tied rank 1, 1, 3)
    let tieState = dobbleGameModule.init({
      players: threePlayers,
      now: 1000,
      rng: createSeededRng(606),
    })
    assert.equal(tieState.drawPile.length, 53) // 57 - 3 player cards - 1 centerCard = 53 (+ 1 center = 54)

    for (let turn = 0; turn < 54; turn++) {
      const winnerId = turn % 2 === 0 ? 'p_a' : 'p_b'
      const match = findCommonSymbol(
        tieState.centerCard,
        tieState.playerCards[winnerId],
      )
      const res = dobbleGameModule.applyMove(
        tieState,
        { round: tieState.round, symbolId: match },
        { playerId: winnerId, players: threePlayers, now: 5000 + turn * 50 },
      )
      assert.equal(res.status, 'accepted')
      tieState = res.state
    }

    assert.equal(dobbleGameModule.isOver(tieState), true)
    const tieResults = dobbleGameModule.getResults(tieState, threePlayers)
    assert.deepEqual(tieResults, [
      { id: 'p_a', name: 'Alice', score: 27, rank: 1 },
      { id: 'p_b', name: 'Bob', score: 27, rank: 1 },
      { id: 'p_c', name: 'Carol', score: 0, rank: 3 },
    ])
  })
})
