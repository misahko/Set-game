import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  createDeck,
  isSet,
  setGameModule,
  DEFAULT_ROUND_TIMEOUT_MS,
} from './index.js'
import {
  GAME_MODULES,
  DEFAULT_GAME_ID,
  getGameModule,
  listGames,
} from '../registry.js'

function makeSeededRng(seed = 7) {
  let s = seed >>> 0
  return () => {
    s = (1664525 * s + 1013904223) >>> 0
    return s / 0x100000000
  }
}

function findValidSetIds(board) {
  for (let i = 0; i < board.length - 2; i++)
    for (let j = i + 1; j < board.length - 1; j++)
      for (let k = j + 1; k < board.length; k++)
        if (isSet(board[i], board[j], board[k]))
          return [board[i].id, board[j].id, board[k].id]
  return null
}

function findInvalidIds(board) {
  for (let i = 0; i < board.length - 2; i++)
    for (let j = i + 1; j < board.length - 1; j++)
      for (let k = j + 1; k < board.length; k++)
        if (!isSet(board[i], board[j], board[k]))
          return [board[i].id, board[j].id, board[k].id]
  return null
}

const PLAYERS = [
  { id: 'p_alice', name: 'Alice', role: 'admin', online: true },
  { id: 'p_bob', name: 'Bob', role: 'player', online: true },
]

describe('shared game registry', () => {
  it('registers SET and rejects unknown or prototype-key gameIds', () => {
    assert.equal(DEFAULT_GAME_ID, 'set')
    assert.equal(getGameModule('set'), setGameModule)
    assert.equal(getGameModule('dobble'), null)
    assert.equal(getGameModule(''), null)
    assert.equal(getGameModule(null), null)
    assert.equal(getGameModule(undefined), null)
    assert.equal(getGameModule('__proto__'), null)
    assert.equal(getGameModule('constructor'), null)
    assert.equal(getGameModule('toString'), null)

    const games = listGames()
    assert.equal(games.length, 1)
    assert.equal(games[0].id, 'set')
    assert.equal(games[0].name, 'SET')
    assert.equal(games[0].minPlayers, 2)
    assert.equal(games[0].maxPlayers, 4)
    assert.ok(Array.isArray(games[0].howToPlay) && games[0].howToPlay.length === 3)
    assert.equal(GAME_MODULES.set, setGameModule)
  })
})

describe('setGameModule contract', () => {
  it('init creates valid state with roundTimerEndsAt and getView hides deck', () => {
    const now = 10_000
    const state = setGameModule.init({
      players: PLAYERS,
      now,
      rng: makeSeededRng(1),
    })

    assert.equal(state.round, 1)
    assert.equal(state.finished, false)
    assert.equal(setGameModule.isOver(state), false)
    assert.equal(
      setGameModule.getTimerDeadline(state),
      now + DEFAULT_ROUND_TIMEOUT_MS,
    )
    assert.deepEqual(setGameModule.getScores(state), { p_alice: 0, p_bob: 0 })

    const view = setGameModule.getView(state, { id: 'p_alice', role: 'admin' })
    assert.equal('deck' in view, false)
    assert.equal('blockedPlayerIds' in view, false)
    assert.equal(view.board.length, state.board.length)
    assert.equal(view.deckSize, state.deck.length)
    assert.equal(view.round, 1)
    assert.equal(view.roundTimerEndsAt, now + DEFAULT_ROUND_TIMEOUT_MS)
    assert.equal(view.isBlocked, false)
  })

  it('applyMove looks only at cardIds (does not require round), handles valid/taken/duplicate/wrong moves', () => {
    const state = setGameModule.init({
      players: PLAYERS,
      now: 1000,
      config: { roundTimeoutMs: 5000 },
      rng: makeSeededRng(2),
    })

    // Duplicate cardIds ignored
    assert.deepEqual(
      setGameModule.applyMove(
        state,
        { cardIds: [state.board[0].id, state.board[0].id, state.board[0].id] },
        { playerId: 'p_alice', players: PLAYERS, now: 1100 },
      ),
      { status: 'ignored' },
    )

    // Wrong set blocks Alice only (broadcast=false)
    const invalidIds = findInvalidIds(state.board)
    const wrong1 = setGameModule.applyMove(
      state,
      { cardIds: invalidIds },
      { playerId: 'p_alice', players: PLAYERS, now: 1200 },
    )
    assert.equal(wrong1.status, 'rejected')
    assert.equal(wrong1.reason, 'wrong_move')
    assert.equal(wrong1.broadcast, false)
    assert.equal(
      setGameModule.getView(wrong1.state, { id: 'p_alice', role: 'admin' }).isBlocked,
      true,
    )
    assert.equal(
      setGameModule.getView(wrong1.state, { id: 'p_bob', role: 'player' }).isBlocked,
      false,
    )

    // Bob also guesses wrong -> allBlocked -> round_skipped with fresh timer deadline!
    const wrong2 = setGameModule.applyMove(
      wrong1.state,
      { cardIds: invalidIds },
      { playerId: 'p_bob', players: PLAYERS, now: 2000 },
    )
    assert.equal(wrong2.status, 'rejected')
    assert.equal(wrong2.reason, 'wrong_move')
    assert.equal(wrong2.broadcast, true)
    assert.deepEqual(wrong2.event, { type: 'round_skipped' })
    assert.equal(wrong2.state.round, 2)
    assert.equal(setGameModule.getTimerDeadline(wrong2.state), 7000)

    // Valid set without move.round succeeds
    const validIds = findValidSetIds(wrong2.state.board)
    const ok = setGameModule.applyMove(
      wrong2.state,
      { cardIds: validIds },
      { playerId: 'p_alice', players: PLAYERS, now: 2500 },
    )
    assert.equal(ok.status, 'accepted')
    assert.deepEqual(ok.event, {
      type: 'set_found',
      playerId: 'p_alice',
      playerName: 'Alice',
    })
    assert.equal(ok.state.scores.p_alice, 1)
    assert.equal(ok.state.round, 3)
    assert.equal(setGameModule.getTimerDeadline(ok.state), 7500)

    // Stale/taken cardIds rejected with reason='taken'
    const taken = setGameModule.applyMove(
      ok.state,
      { cardIds: validIds },
      { playerId: 'p_bob', players: PLAYERS, now: 2600 },
    )
    assert.equal(taken.status, 'rejected')
    assert.equal(taken.reason, 'taken')
    assert.equal(taken.broadcast, false)
  })

  it('onTimeout deals cards when deck>0 and emits round_skipped (not cards_added) when deck===0', () => {
    const state = setGameModule.init({
      players: PLAYERS,
      now: 1000,
      config: { roundTimeoutMs: 5000 },
      rng: makeSeededRng(3),
    })

    const t1 = setGameModule.onTimeout(state, { players: PLAYERS, now: 6000 })
    assert.equal(t1.changed, true)
    assert.equal(t1.event.type, 'cards_added')
    assert.equal(t1.state.board.length, state.board.length + 3)
    assert.equal(t1.state.roundTimerEndsAt, 11_000)

    // Empty deck with valid set still on board -> round_skipped, not cards_added
    const deck = createDeck()
    const emptyDeckState = {
      ...state,
      board: [deck[0], deck[1], deck[2]],
      deck: [],
      blockedPlayerIds: ['p_alice'],
    }
    const t2 = setGameModule.onTimeout(emptyDeckState, {
      players: PLAYERS,
      now: 12_000,
    })
    assert.equal(t2.changed, true)
    assert.deepEqual(t2.event, { type: 'round_skipped' })
    assert.equal(t2.state.round, emptyDeckState.round + 1)
    assert.deepEqual(t2.state.blockedPlayerIds, [])
    assert.equal(t2.state.roundTimerEndsAt, 17_000)
  })

  it('onPlayersChanged unblocks remaining player with new timer when opponent goes offline', () => {
    const state = setGameModule.init({
      players: PLAYERS,
      now: 1000,
      config: { roundTimeoutMs: 5000 },
      rng: makeSeededRng(4),
    })
    const invalidIds = findInvalidIds(state.board)
    const blocked = setGameModule.applyMove(
      state,
      { cardIds: invalidIds },
      { playerId: 'p_alice', players: PLAYERS, now: 1500 },
    )

    const playersBobOffline = [
      { id: 'p_alice', name: 'Alice', role: 'admin', online: true },
      { id: 'p_bob', name: 'Bob', role: 'player', online: false },
    ]
    const updated = setGameModule.onPlayersChanged(blocked.state, {
      players: playersBobOffline,
      now: 3000,
    })
    assert.equal(updated.changed, true)
    assert.deepEqual(updated.event, { type: 'round_skipped' })
    assert.equal(updated.state.round, 2)
    assert.deepEqual(updated.state.blockedPlayerIds, [])
    assert.equal(updated.state.roundTimerEndsAt, 8000)
  })

  it('getResults excludes spectators and ranks players descending by score', () => {
    const state = setGameModule.init({
      players: PLAYERS,
      now: 1000,
      rng: makeSeededRng(5),
    })
    state.scores = { p_alice: 2, p_bob: 5 }

    const withSpectator = [
      ...PLAYERS,
      { id: 'p_spec', name: 'Carol', role: 'spectator', online: true },
    ]
    const results = setGameModule.getResults(state, withSpectator)
    assert.deepEqual(results, [
      { id: 'p_bob', name: 'Bob', score: 5, rank: 1 },
      { id: 'p_alice', name: 'Alice', score: 2, rank: 2 },
    ])
  })
})
