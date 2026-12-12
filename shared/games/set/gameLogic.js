export const SHAPES   = ['oval', 'diamond', 'squiggle']
export const COLORS   = ['red', 'green', 'purple']
export const SHADINGS = ['solid', 'striped', 'empty']
export const COUNTS   = [1, 2, 3]

/**
 * Generates all 81 unique Set cards (3^4 combinations) in canonical order.
 * @returns {Card[]}
 */
export function createDeck() {
  const cards = []
  let id = 0

  for (const shape   of SHAPES)
  for (const color   of COLORS)
  for (const shading of SHADINGS)
  for (const count   of COUNTS)
    cards.push({ id: id++, shape, color, shading, count })

  return cards
}

/**
 * Generates all 81 unique Set cards (3^4 combinations) and returns them
 * in a random order (Fisher-Yates shuffle).
 * @param {() => number} [rng=Math.random]
 * @returns {Card[]}
 */
export function generateDeck(rng = Math.random) {
  return shuffle(createDeck(), rng)
}

/** Returns a new shuffled copy of the array (Fisher-Yates). */
export function shuffle(arr, rng = Math.random) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/**
 * Returns true if the three cards form a valid Set.
 *
 * Rule: for each of the 4 properties (shape, color, shading, count),
 * the values across the 3 cards must be either all-same (unique count = 1)
 * or all-different (unique count = 3).  A count of 2 means "two same, one
 * different" which is always invalid.
 *
 * @param {Card} c1
 * @param {Card} c2
 * @param {Card} c3
 * @returns {boolean}
 */
export function isSet(c1, c2, c3) {
  if (!c1 || !c2 || !c3) return false
  if (c1 === c2 || c1 === c3 || c2 === c3) return false
  if (
    c1.id !== undefined &&
    c2.id !== undefined &&
    c3.id !== undefined &&
    new Set([c1.id, c2.id, c3.id]).size !== 3
  ) {
    return false
  }

  let identicalProps = 0
  for (const prop of ['shape', 'color', 'shading', 'count']) {
    const unique = new Set([c1[prop], c2[prop], c3[prop]]).size
    if (unique === 2) return false
    if (unique === 1) identicalProps++
  }
  return identicalProps < 4
}

/**
 * Returns true if at least one valid set exists among all C(n,3)
 * combinations of the board cards.  Used to decide whether to deal
 * extra cards or declare the game over.
 *
 * Worst-case: C(21,3) = 1330 iterations — well within sync budget.
 *
 * @param {Card[]} board
 * @returns {boolean}
 */
export function boardHasSet(board) {
  const n = board.length
  for (let i = 0; i < n - 2; i++)
  for (let j = i + 1; j < n - 1; j++)
  for (let k = j + 1; k < n; k++)
    if (isSet(board[i], board[j], board[k])) return true
  return false
}
