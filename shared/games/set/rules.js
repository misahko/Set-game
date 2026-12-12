import { boardHasSet, isSet } from './gameLogic.js'

export const INITIAL_BOARD_SIZE = 12
export const DEAL_COUNT = 3
export const SET_SIZE = 3

/**
 * Returns true when the deck is empty and no valid set exists on the board.
 * @param {Card[]} board
 * @param {Card[]} deck
 * @returns {boolean}
 */
export function isGameOver(board, deck) {
  return deck.length === 0 && !boardHasSet(board)
}

/**
 * Pure equivalent of server's ensureSetOnBoard:
 * While the board has no valid set and the deck is non-empty, appends 3 cards
 * from the front of the deck to the end of the board.
 * @param {Card[]} board
 * @param {Card[]} deck
 * @returns {{ board: Card[], deck: Card[], hasSet: boolean }}
 */
export function ensureSetOnBoard(board, deck) {
  const nextBoard = [...board]
  const nextDeck = [...deck]

  while (!boardHasSet(nextBoard) && nextDeck.length > 0) {
    nextBoard.push(...nextDeck.splice(0, DEAL_COUNT))
  }

  return {
    board: nextBoard,
    deck: nextDeck,
    hasSet: boardHasSet(nextBoard),
  }
}

/**
 * Deals the initial 12 cards from the front of the deck and ensures at least
 * one valid set exists on the board.
 * @param {Card[]} deck
 * @returns {{ board: Card[], deck: Card[], hasSet: boolean, blockedPlayerIds: string[], round: number }}
 */
export function dealInitialBoard(deck) {
  const initialBoard = deck.slice(0, INITIAL_BOARD_SIZE)
  const remainingDeck = deck.slice(INITIAL_BOARD_SIZE)
  const ensured = ensureSetOnBoard(initialBoard, remainingDeck)

  return {
    board: ensured.board,
    deck: ensured.deck,
    hasSet: ensured.hasSet,
    blockedPlayerIds: [],
    round: 1,
  }
}

/**
 * Pure score increment for a player by id.
 * @param {Array<{ id: string, score: number }>} users
 * @param {string} playerId
 * @param {number} [delta=1]
 * @returns {Array<{ id: string, score: number }>}
 */
export function incrementPlayerScore(users, playerId, delta = 1) {
  return users.map((u) =>
    u.id === playerId ? { ...u, score: u.score + delta } : { ...u },
  )
}

/**
 * Returns a new array of non-spectator players sorted by score descending.
 * @param {Array<{ role?: string, score: number }>} users
 * @returns {Array<{ role?: string, score: number }>}
 */
export function rankPlayersByScore(users) {
  return users
    .filter((u) => u.role !== 'spectator')
    .sort((a, b) => b.score - a.score)
}

/**
 * Returns true if every online non-spectator player is in blockedPlayerIds.
 * @param {Array<{ id: string, role: string, online?: boolean }>} users
 * @param {string[]} blockedPlayerIds
 * @returns {boolean}
 */
export function areAllActivePlayersBlocked(users, blockedPlayerIds) {
  const activePlayers = users.filter(
    (u) => u.role !== 'spectator' && u.online !== false,
  )
  return (
    activePlayers.length > 0 &&
    activePlayers.every((u) => blockedPlayerIds.includes(u.id))
  )
}

/**
 * Pure transition when all active online players are blocked.
 * Clears blockedPlayerIds, advances round, and checks whether a set still exists.
 * @param {{ board: Card[], deck: Card[], users: User[], round?: number }} state
 */
export function resolveAllBlocked({ board, deck, users, round = 1 }) {
  const ensured = ensureSetOnBoard(board, deck)
  const gameOver = !ensured.hasSet

  return {
    outcome: gameOver ? 'blocked_game_over' : 'round_skipped',
    allBlocked: true,
    gameOver,
    board: ensured.board,
    deck: ensured.deck,
    users: users.map((u) => ({ ...u })),
    rankedUsers: gameOver ? rankPlayersByScore(users) : undefined,
    blockedPlayerIds: [],
    round: round + 1,
  }
}

/**
 * Pure state transition for a check_set claim, preserving exact current server behavior.
 * @param {{ board: Card[], deck: Card[], users: User[], blockedPlayerIds?: string[], round?: number }} state
 * @param {{ playerId: string, cardIds: number[] }} claim
 */
export function evaluateSetClaim(
  { board, deck, users, blockedPlayerIds = [], round = 1 },
  { playerId, cardIds },
) {
  const user = users.find((u) => u.id === playerId)
  if (!user || user.role === 'spectator') return { outcome: 'ignored' }
  if (
    !Array.isArray(cardIds) ||
    cardIds.length !== SET_SIZE ||
    new Set(cardIds).size !== SET_SIZE
  ) {
    return { outcome: 'ignored' }
  }
  if (blockedPlayerIds.includes(playerId)) return { outcome: 'ignored' }

  const cards = cardIds
    .map((id) => board.find((c) => c.id === id))
    .filter(Boolean)

  if (cards.length !== SET_SIZE) {
    return { outcome: 'taken', reason: 'taken' }
  }

  if (!isSet(...cards)) {
    const nextBlocked = [...blockedPlayerIds, playerId]
    const blockedRound = round
    const allBlocked = areAllActivePlayersBlocked(users, nextBlocked)

    if (!allBlocked) {
      return {
        outcome: 'blocked',
        blockedRound,
        allBlocked: false,
        gameOver: false,
        board: [...board],
        deck: [...deck],
        users: users.map((u) => ({ ...u })),
        blockedPlayerIds: nextBlocked,
        round,
      }
    }

    return {
      ...resolveAllBlocked({ board, deck, users, round }),
      blockedRound,
    }
  }

  // Valid set: remove matched cards preserving relative order, append 3 from front of deck if < 12
  const remainingBoard = board.filter((c) => !cardIds.includes(c.id))
  const remainingDeck = [...deck]
  const refilledBoard =
    remainingBoard.length < INITIAL_BOARD_SIZE
      ? [...remainingBoard, ...remainingDeck.splice(0, DEAL_COUNT)]
      : remainingBoard

  const nextUsers = incrementPlayerScore(users, playerId, 1)
  const ensured = ensureSetOnBoard(refilledBoard, remainingDeck)
  const gameOver = !ensured.hasSet

  return {
    outcome: gameOver ? 'game_over' : 'valid_set',
    gameOver,
    board: ensured.board,
    deck: ensured.deck,
    users: nextUsers,
    rankedUsers: gameOver ? rankPlayersByScore(nextUsers) : undefined,
    blockedPlayerIds: [],
    round: round + 1,
    lastSet: {
      playerId,
      playerName: user.name,
    },
  }
}

/**
 * Pure state transition for the 3-minute inactivity timer (+3 cards and unblock all).
 * Preserves exact current server behavior when deck is empty vs non-empty.
 * @param {Card[]} board
 * @param {Card[]} deck
 * @returns {{ board: Card[], deck: Card[], blockedPlayerIds: string[], gameOver: boolean }}
 */
export function dealTimerCards(board, deck) {
  if (deck.length > 0) {
    const withThree = [...board, ...deck.slice(0, DEAL_COUNT)]
    const restDeck = deck.slice(DEAL_COUNT)
    const ensured = ensureSetOnBoard(withThree, restDeck)

    return {
      board: ensured.board,
      deck: ensured.deck,
      cardsAdded: ensured.board.length - board.length,
      blockedPlayerIds: [],
      gameOver: !ensured.hasSet,
    }
  }

  const hasSet = boardHasSet(board)
  return {
    board: [...board],
    deck: [],
    cardsAdded: 0,
    blockedPlayerIds: [],
    gameOver: !hasSet,
  }
}
