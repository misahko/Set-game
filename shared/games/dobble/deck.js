export const DOBBLE_ORDER = 7
export const SYMBOLS_PER_CARD = DOBBLE_ORDER + 1
export const DOBBLE_DECK_SIZE = DOBBLE_ORDER * DOBBLE_ORDER + DOBBLE_ORDER + 1

/**
 * Generates the canonical 57-card Dobble deck using the finite projective plane PG(2, 7).
 * Every card has 8 distinct symbols (0..56), and any two distinct cards share exactly 1 symbol.
 */
export function createDobbleDeck() {
  const n = DOBBLE_ORDER
  const rawCards = []

  // Line at infinity: [0, 1, 2, 3, 4, 5, 6, 7]
  rawCards.push(Array.from({ length: n + 1 }, (_, i) => i))

  // 7 vertical lines through point at infinity #7
  for (let x = 0; x < n; x++) {
    const symbols = [n]
    for (let y = 0; y < n; y++) {
      symbols.push(n + 1 + n * x + y)
    }
    rawCards.push(symbols)
  }

  // 49 sloped lines y = (m * x + b) mod 7, each through point at infinity #m
  for (let m = 0; m < n; m++) {
    for (let b = 0; b < n; b++) {
      const symbols = [m]
      for (let x = 0; x < n; x++) {
        const y = (m * x + b) % n
        symbols.push(n + 1 + n * x + y)
      }
      rawCards.push(symbols)
    }
  }

  return rawCards.map((symbols, id) => ({
    id,
    symbols: [...symbols],
  }))
}

/**
 * Pure Fisher-Yates shuffle returning a new array of cloned card objects.
 */
export function shuffleDobbleDeck(cards, rng = Math.random) {
  const result = cards.map((card) => ({
    id: card.id,
    symbols: [...card.symbols],
  }))

  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }

  return result
}

export function generateDobbleDeck(rng = Math.random) {
  return shuffleDobbleDeck(createDobbleDeck(), rng)
}

/**
 * Finds the unique shared symbolId between two cards, or null if none exists.
 */
export function findCommonSymbol(cardA, cardB) {
  if (!cardA?.symbols || !cardB?.symbols) return null
  const setA = new Set(cardA.symbols)
  for (const symbolId of cardB.symbols) {
    if (setA.has(symbolId)) return symbolId
  }
  return null
}
