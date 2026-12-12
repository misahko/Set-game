import { generateDeck } from './gameLogic.js'
import {
  areAllActivePlayersBlocked,
  dealInitialBoard,
  dealTimerCards,
  evaluateSetClaim,
  resolveAllBlocked,
} from './rules.js'
import { HOW_TO_PLAY } from './howToPlay.js'

export const DEFAULT_ROUND_TIMEOUT_MS = 3 * 60 * 1000

function toEvalUsers(players, scores) {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    online: p.online,
    score: scores[p.id] ?? 0,
  }))
}

export const setGameModule = Object.freeze({
  id: 'set',
  name: 'SET',
  description: 'Знайди 3 картки, де кожна властивість однакова або різна у всіх.',
  minPlayers: 2,
  maxPlayers: 4,
  howToPlay: HOW_TO_PLAY,

  init({ players = [], now = Date.now(), config = {}, rng = Math.random } = {}) {
    const roundTimeoutMs = Number(
      config?.roundTimeoutMs ?? DEFAULT_ROUND_TIMEOUT_MS,
    )
    const initial = dealInitialBoard(generateDeck(rng))
    const scores = {}
    for (const p of players) {
      if (p.role !== 'spectator') scores[p.id] = 0
    }
    const finished = !initial.hasSet

    return {
      board: initial.board,
      deck: initial.deck,
      round: initial.round,
      blockedPlayerIds: [],
      scores,
      roundTimeoutMs,
      roundTimerEndsAt: finished ? null : now + roundTimeoutMs,
      finished,
    }
  },

  applyMove(state, move, { playerId, players = [], now = Date.now() } = {}) {
    if (state.finished) return { status: 'ignored' }

    const usersForEval = toEvalUsers(players, state.scores)
    const result = evaluateSetClaim(
      {
        board: state.board,
        deck: state.deck,
        users: usersForEval,
        blockedPlayerIds: state.blockedPlayerIds,
        round: state.round,
      },
      { playerId, cardIds: move?.cardIds },
    )

    if (result.outcome === 'ignored') {
      return { status: 'ignored' }
    }

    if (result.outcome === 'taken') {
      return {
        status: 'rejected',
        state,
        reason: 'taken',
        broadcast: false,
      }
    }

    if (result.outcome === 'blocked') {
      return {
        status: 'rejected',
        state: {
          ...state,
          blockedPlayerIds: result.blockedPlayerIds,
        },
        reason: 'wrong_move',
        broadcast: false,
      }
    }

    if (
      result.outcome === 'round_skipped' ||
      result.outcome === 'blocked_game_over'
    ) {
      const finished = result.gameOver
      const nextState = {
        ...state,
        board: result.board,
        deck: result.deck,
        blockedPlayerIds: result.blockedPlayerIds,
        round: result.round,
        roundTimerEndsAt: finished ? null : now + state.roundTimeoutMs,
        finished,
      }

      return {
        status: 'rejected',
        state: nextState,
        reason: 'wrong_move',
        broadcast: !finished,
        event: finished ? null : { type: 'round_skipped' },
      }
    }

    // Valid set ('valid_set' | 'game_over')
    const nextScores = { ...state.scores }
    for (const u of result.users) {
      if (u.role !== 'spectator') nextScores[u.id] = u.score
    }
    const finished = result.gameOver
    const nextState = {
      ...state,
      board: result.board,
      deck: result.deck,
      blockedPlayerIds: result.blockedPlayerIds,
      round: result.round,
      scores: nextScores,
      roundTimerEndsAt: finished ? null : now + state.roundTimeoutMs,
      finished,
    }

    return {
      status: 'accepted',
      state: nextState,
      event: {
        type: 'set_found',
        playerId: result.lastSet.playerId,
        playerName: result.lastSet.playerName,
      },
    }
  },

  getView(state, viewer = { id: null, role: 'spectator' }) {
    const isBlocked =
      viewer.role !== 'spectator' &&
      viewer.id !== null &&
      state.blockedPlayerIds.includes(viewer.id)

    return {
      board: state.board,
      deckSize: state.deck.length,
      round: state.round,
      roundTimerEndsAt: state.roundTimerEndsAt,
      isBlocked,
    }
  },

  getTimerDeadline(state) {
    return state.finished ? null : state.roundTimerEndsAt
  },

  onTimeout(state, { now = Date.now() } = {}) {
    if (state.finished || state.roundTimerEndsAt === null) {
      return { state, changed: false, event: null }
    }

    const timerResult = dealTimerCards(state.board, state.deck)

    if (timerResult.gameOver) {
      return {
        state: {
          ...state,
          board: timerResult.board,
          deck: timerResult.deck,
          blockedPlayerIds: [],
          roundTimerEndsAt: null,
          finished: true,
        },
        changed: true,
        event: null,
      }
    }

    if (timerResult.cardsAdded > 0) {
      return {
        state: {
          ...state,
          board: timerResult.board,
          deck: timerResult.deck,
          blockedPlayerIds: timerResult.blockedPlayerIds,
          roundTimerEndsAt: now + state.roundTimeoutMs,
        },
        changed: true,
        event: { type: 'cards_added', count: timerResult.cardsAdded },
      }
    }

    return {
      state: {
        ...state,
        board: timerResult.board,
        deck: timerResult.deck,
        blockedPlayerIds: timerResult.blockedPlayerIds,
        round: state.round + 1,
        roundTimerEndsAt: now + state.roundTimeoutMs,
      },
      changed: true,
      event: { type: 'round_skipped' },
    }
  },

  onPlayersChanged(state, { players = [], now = Date.now() } = {}) {
    if (state.finished) return { state, changed: false, event: null }

    const activeIds = new Set(
      players.filter((p) => p.role !== 'spectator').map((p) => p.id),
    )
    const cleanedBlocked = state.blockedPlayerIds.filter((id) =>
      activeIds.has(id),
    )

    if (areAllActivePlayersBlocked(players, cleanedBlocked)) {
      const resolved = resolveAllBlocked({
        board: state.board,
        deck: state.deck,
        users: toEvalUsers(players, state.scores),
        round: state.round,
      })
      const finished = resolved.gameOver

      return {
        state: {
          ...state,
          board: resolved.board,
          deck: resolved.deck,
          blockedPlayerIds: resolved.blockedPlayerIds,
          round: resolved.round,
          roundTimerEndsAt: finished ? null : now + state.roundTimeoutMs,
          finished,
        },
        changed: true,
        event: finished ? null : { type: 'round_skipped' },
      }
    }

    const nextState =
      cleanedBlocked.length !== state.blockedPlayerIds.length
        ? { ...state, blockedPlayerIds: cleanedBlocked }
        : state

    return { state: nextState, changed: false, event: null }
  },

  isOver(state) {
    return Boolean(state.finished)
  },

  getScores(state) {
    return { ...state.scores }
  },

  getResults(state, players = []) {
    return players
      .filter((p) => p.role !== 'spectator')
      .map((p) => ({
        id: p.id,
        name: p.name,
        score: state.scores[p.id] ?? 0,
      }))
      .sort((a, b) => b.score - a.score)
      .map((entry, idx) => ({
        ...entry,
        rank: idx + 1,
      }))
  },
})
