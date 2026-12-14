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
