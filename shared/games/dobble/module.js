import { SYMBOL_COUNT } from './symbols.js'
import { generateDobbleDeck } from './deck.js'
import { HOW_TO_PLAY } from './howToPlay.js'

export const DEFAULT_PENALTY_MS = 3000

function generateLayoutSeed(seedRng = Math.random) {
  return (Math.floor(seedRng() * 0xffffffff) >>> 0) || 1
}

function pruneBlockedUntil(blockedUntil, now) {
  const next = {}
  let removed = 0
  for (const [id, until] of Object.entries(blockedUntil ?? {})) {
    if (typeof until === 'number' && until > now) {
      next[id] = until
    } else {
      removed++
    }
  }
  return { next, removed }
}

/**
 * Pure Dobble ("Вежа" / Tower mode, 2-4 players) implementation of the shared GameModule contract.
 */
export const dobbleGameModule = Object.freeze({
  id: 'dobble',
  name: 'Dobble',
  description: 'Швидкісна гра на уважність: знайди спільний символ першим.',
  minPlayers: 2,
  maxPlayers: 4,
  howToPlay: HOW_TO_PLAY,

  init({ players = [], config = {}, rng } = {}) {
    const activePlayers = players.filter((p) => p.role !== 'spectator')
    const deck = generateDobbleDeck(rng ?? config?.deckRng ?? Math.random)

    // Layout seed is independent from deck shuffling
    const layoutSeed =
      Number.isInteger(config?.layoutSeed) && config.layoutSeed !== 0
        ? config.layoutSeed >>> 0
        : generateLayoutSeed(config?.seedRng)

    const playerCards = {}
    const scores = {}
    activePlayers.forEach((p, idx) => {
      if (idx < deck.length) {
        playerCards[p.id] = deck[idx]
      }
      scores[p.id] = 0
    })

    const centerCard = deck[activePlayers.length] ?? null
    const drawPile = deck.slice(activePlayers.length + 1)
    const penaltyMs = Number(config?.penaltyMs ?? DEFAULT_PENALTY_MS)

    return {
      round: 1,
      layoutSeed,
      centerCard,
      drawPile,
      playerCards,
      scores,
      blockedUntil: {},
      penaltyMs,
      finished: centerCard === null,
    }
  },

  applyMove(state, move, { playerId, players = [], now = Date.now() } = {}) {
    if (!state || state.finished || !state.centerCard) {
      return { status: 'ignored' }
    }

    if (typeof playerId !== 'string') {
      return { status: 'ignored' }
    }

    const actor = players.find(
      (p) => p.id === playerId && p.role !== 'spectator',
    )
    if (!actor || !Object.hasOwn(state.playerCards, playerId)) {
      return { status: 'ignored' }
    }

    if (!move || typeof move !== 'object' || Array.isArray(move)) {
      return { status: 'ignored' }
    }

    const { round, symbolId } = move
    if (!Number.isInteger(round) || round < 1) {
      return { status: 'ignored' }
    }
    if (
      !Number.isInteger(symbolId) ||
      symbolId < 0 ||
      symbolId >= SYMBOL_COUNT
    ) {
      return { status: 'ignored' }
    }

    if ((state.blockedUntil[playerId] ?? 0) > now) {
      return { status: 'ignored' }
    }

    if (round !== state.round) {
      return {
        status: 'rejected',
        state,
        reason: 'stale_round',
        broadcast: false,
      }
    }

    // Symbol not present on the current central card must not alter state or penalize
    if (!state.centerCard.symbols.includes(symbolId)) {
      return { status: 'ignored' }
    }

    const myCard = state.playerCards[playerId]
    if (!myCard || !myCard.symbols.includes(symbolId)) {
      return {
        status: 'rejected',
        state: {
          ...state,
          blockedUntil: {
            ...state.blockedUntil,
            [playerId]: now + state.penaltyMs,
          },
        },
        reason: 'wrong_move',
        broadcast: false,
      }
    }

    const claimedCard = state.centerCard
    const nextCenterCard = state.drawPile[0] ?? null
    const nextDrawPile = state.drawPile.slice(1)
    const finished = nextCenterCard === null

    const nextBlockedUntil = finished
      ? {}
      : pruneBlockedUntil(state.blockedUntil, now).next

    return {
      status: 'accepted',
      state: {
        ...state,
        round: state.round + 1,
        centerCard: nextCenterCard,
        drawPile: nextDrawPile,
        playerCards: {
          ...state.playerCards,
          [playerId]: claimedCard,
        },
        scores: {
          ...state.scores,
          [playerId]: (state.scores[playerId] ?? 0) + 1,
        },
        blockedUntil: nextBlockedUntil,
        finished,
      },
      event: {
        type: 'card_claimed',
        playerId,
        playerName: actor.name,
        symbolId,
        round: state.round,
      },
    }
  },

  getView(state, viewer, { players = [], now = Date.now() } = {}) {
    const isPlayer =
      viewer?.role !== 'spectator' &&
      typeof viewer?.id === 'string' &&
      Object.hasOwn(state.playerCards, viewer.id)

    const until = isPlayer ? (state.blockedUntil[viewer.id] ?? 0) : 0
    const blockedMsLeft = until > now ? Math.max(0, until - now) : 0

    const playerCardCounts = Object.fromEntries(
      players
        .filter((p) => p.role !== 'spectator')
        .map((p) => [p.id, 1 + (state.scores[p.id] ?? 0)]),
    )

    return {
      round: state.round,
      layoutSeed: state.layoutSeed,
      centerCard: state.centerCard,
      myCard: isPlayer ? state.playerCards[viewer.id] : null,
      remainingCount: (state.centerCard ? 1 : 0) + state.drawPile.length,
      playerCardCounts,
      isBlocked: blockedMsLeft > 0,
      blockedMsLeft,
    }
  },

  getTimerDeadline(state) {
    if (!state || state.finished) return null
    const deadlines = Object.values(state.blockedUntil ?? {}).filter(
      (ts) => typeof ts === 'number',
    )
    return deadlines.length > 0 ? Math.min(...deadlines) : null
  },

  onTimeout(state, { now = Date.now() } = {}) {
    if (!state || state.finished) {
      return { state, changed: false, event: null }
    }

    const { next, removed } = pruneBlockedUntil(state.blockedUntil, now)
    if (removed === 0) {
      return { state, changed: false, event: null }
    }

    return {
      state: {
        ...state,
        blockedUntil: next,
      },
      changed: true,
      event: { type: 'penalty_expired' },
    }
  },

  onPlayersChanged(state, { players = [] } = {}) {
    if (!state || state.finished) {
      return { state, changed: false, event: null }
    }

    const activeIds = new Set(
      players.filter((p) => p.role !== 'spectator').map((p) => p.id),
    )

    let changedBlocked = false
    const cleaned = {}
    for (const [id, until] of Object.entries(state.blockedUntil ?? {})) {
      if (activeIds.has(id)) {
        cleaned[id] = until
      } else {
        changedBlocked = true
      }
    }

    const nextState = changedBlocked ? { ...state, blockedUntil: cleaned } : state
    return { state: nextState, changed: false, event: null }
  },

  isOver(state) {
    return Boolean(state?.finished)
  },

  getScores(state) {
    return { ...state.scores }
  },

  getResults(state, players = []) {
    const sorted = players
      .filter((p) => p.role !== 'spectator')
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: state.scores[p.id] ?? 0,
      }))
      .sort((a, b) => b.score - a.score)

    let prevRank = 1
    return sorted.map((entry, idx) => {
      const rank =
        idx > 0 && entry.score === sorted[idx - 1].score ? prevRank : idx + 1
      prevRank = rank
      return { ...entry, rank }
    })
  },
})
