import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  SHAPES,
  COLORS,
  SHADINGS,
  COUNTS,
  createDeck,
  shuffle,
  generateDeck,
  isSet,
  boardHasSet,
  isGameOver,
  ensureSetOnBoard,
  dealInitialBoard,
  incrementPlayerScore,
  rankPlayersByScore,
  areAllActivePlayersBlocked,
  resolveAllBlocked,
  evaluateSetClaim,
  dealTimerCards,
} from './index.js'

const FULL_DECK = createDeck()

function cardBy(shape, color, shading, count) {
  const found = FULL_DECK.find(
    (c) =>
      c.shape === shape &&
      c.color === color &&
      c.shading === shading &&
      c.count === count,
  )
  assert.ok(found, `Card not found: ${shape}/${color}/${shading}/${count}`)
  return found
}

// Known 12-card cap set (zero valid sets among all C(12,3)=220 triples)
const NO_SET_12 = [
  cardBy('oval', 'red', 'solid', 1),
  cardBy('oval', 'red', 'solid', 2),
  cardBy('oval', 'red', 'striped', 1),
  cardBy('oval', 'red', 'striped', 2),
  cardBy('oval', 'green', 'solid', 1),
  cardBy('oval', 'green', 'solid', 2),
  cardBy('oval', 'green', 'striped', 1),
  cardBy('oval', 'green', 'striped', 2),
  cardBy('diamond', 'red', 'solid', 1),
  cardBy('diamond', 'red', 'solid', 2),
  cardBy('diamond', 'red', 'striped', 1),
  cardBy('diamond', 'red', 'striped', 2),
]

function makeSeededRng(seed = 42) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

describe('SET deck and shuffle', () => {
  it('createDeck generates 81 unique cards with ids 0..80 in canonical order', () => {
    const deck = createDeck()
    assert.equal(deck.length, 81)
    assert.deepEqual(
      deck.map((c) => c.id),
      Array.from({ length: 81 }, (_, i) => i),
    )

    const keys = new Set(
      deck.map((c) => `${c.shape}|${c.color}|${c.shading}|${c.count}`),
    )
    assert.equal(keys.size, 81)

    assert.deepEqual(deck[0], {
      id: 0,
      shape: SHAPES[0],
      color: COLORS[0],
      shading: SHADINGS[0],
      count: COUNTS[0],
    })
    assert.deepEqual(deck[80], {
      id: 80,
      shape: SHAPES[2],
      color: COLORS[2],
      shading: SHADINGS[2],
      count: COUNTS[2],
    })
  })

  it('shuffle does not mutate input and is deterministic with injected rng', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8]
    const snapshot = [...input]

    const first = shuffle(input, makeSeededRng(123))
    const second = shuffle(input, makeSeededRng(123))

    assert.deepEqual(input, snapshot)
    assert.deepEqual(first, second)
    assert.notDeepEqual(first, input)
    assert.deepEqual([...first].sort((a, b) => a - b), input)
  })

  it('generateDeck returns 81 unique shuffled cards', () => {
    const deck = generateDeck(makeSeededRng(99))
    assert.equal(deck.length, 81)
    assert.equal(new Set(deck.map((c) => c.id)).size, 81)
    assert.notDeepEqual(
      deck.map((c) => c.id),
      FULL_DECK.map((c) => c.id),
    )
  })
})

describe('SET validation (isSet, boardHasSet, isGameOver)', () => {
  it('accepts valid sets (all different, mixed same/different)', () => {
    // All 4 properties different
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('diamond', 'green', 'striped', 2),
        cardBy('squiggle', 'purple', 'empty', 3),
      ),
      true,
    )

    // Same shape & color, different shading & count
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('oval', 'red', 'striped', 2),
        cardBy('oval', 'red', 'empty', 3),
      ),
      true,
    )
  })

  it('rejects invalid sets failing on each individual property', () => {
    // 2 same shape, 1 different
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('oval', 'green', 'striped', 2),
        cardBy('diamond', 'purple', 'empty', 3),
      ),
      false,
    )
    // 2 same color, 1 different
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('diamond', 'red', 'striped', 2),
        cardBy('squiggle', 'green', 'empty', 3),
      ),
      false,
    )
    // 2 same shading, 1 different
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('diamond', 'green', 'solid', 2),
        cardBy('squiggle', 'purple', 'empty', 3),
      ),
      false,
    )
    // 2 same count, 1 different
    assert.equal(
      isSet(
        cardBy('oval', 'red', 'solid', 1),
        cardBy('diamond', 'green', 'striped', 1),
        cardBy('squiggle', 'purple', 'empty', 3),
      ),
      false,
    )
  })

  it('rejects duplicate cards in isSet (same reference, same id, or identical properties)', () => {
    const c = cardBy('oval', 'red', 'solid', 1)
    const c2 = cardBy('oval', 'red', 'solid', 2)
    assert.equal(isSet(c, c, c), false)
    assert.equal(isSet(c, c, c2), false)
    assert.equal(isSet({ ...c }, { ...c }, { ...c }), false)
    assert.equal(
      isSet(
        { shape: 'oval', color: 'red', shading: 'solid', count: 1 },
        { shape: 'oval', color: 'red', shading: 'solid', count: 1 },
        { shape: 'oval', color: 'red', shading: 'solid', count: 1 },
      ),
      false,
    )
  })

  it('boardHasSet accurately detects absence and presence of a set', () => {
    assert.equal(boardHasSet(NO_SET_12), false)
    assert.equal(
      boardHasSet([...NO_SET_12, cardBy('oval', 'red', 'solid', 3)]),
      true,
    )
  })

  it('isGameOver is true only when deck is empty and board has no set', () => {
    const extraCard = cardBy('squiggle', 'purple', 'empty', 3)
    assert.equal(isGameOver(NO_SET_12, []), true)
    assert.equal(isGameOver(NO_SET_12, [extraCard]), false)
    assert.equal(
      isGameOver([...NO_SET_12, cardBy('oval', 'red', 'solid', 3)], []),
      false,
    )
  })
})

describe('SET dealing order and board positioning', () => {
  it('dealInitialBoard draws deck[0..11] and appends deck[12..14] when first 12 have no set', () => {
    // Card at index 12 completes a set with NO_SET_12[0] and NO_SET_12[1]
    const completingTriple = [
      cardBy('oval', 'red', 'solid', 3),
      cardBy('diamond', 'purple', 'empty', 1),
      cardBy('squiggle', 'purple', 'empty', 2),
    ]
    const tail = [cardBy('squiggle', 'green', 'empty', 3)]
    const deck = [...NO_SET_12, ...completingTriple, ...tail]
    const originalDeckIds = deck.map((c) => c.id)

    const result = dealInitialBoard(deck)

    // Does not mutate input deck
    assert.deepEqual(
      deck.map((c) => c.id),
      originalDeckIds,
    )
    assert.equal(result.hasSet, true)
    assert.equal(result.round, 1)
    assert.deepEqual(result.blockedPlayerIds, [])
    assert.equal(result.board.length, 15)
    assert.deepEqual(
      result.board.map((c) => c.id),
      [...NO_SET_12, ...completingTriple].map((c) => c.id),
    )
    assert.deepEqual(
      result.deck.map((c) => c.id),
      tail.map((c) => c.id),
    )
  })

  it('valid set on 12-card board compacts remaining cards and appends 3 cards from front of deck at the end', () => {
    const setCardA = cardBy('oval', 'red', 'solid', 1)
    const setCardB = cardBy('oval', 'red', 'solid', 2)
    const setCardC = cardBy('oval', 'red', 'solid', 3)
    const others = NO_SET_12.filter(
      (c) => c.id !== setCardA.id && c.id !== setCardB.id,
    ).slice(0, 9)

    // Place the set cards at indices 1, 5, 9 so we verify compaction + end append
    const board = [
      others[0],
      setCardA,
      others[1],
      others[2],
      others[3],
      setCardB,
      others[4],
      others[5],
      others[6],
      setCardC,
      others[7],
      others[8],
    ]

    // Next 3 cards in deck include a valid set with others[0] & others[1]
    // others[0] = (oval, red, striped, 1), others[1] = (oval, red, striped, 2)
    const drawTriple = [
      cardBy('oval', 'red', 'striped', 3),
      cardBy('squiggle', 'purple', 'empty', 1),
      cardBy('squiggle', 'purple', 'empty', 2),
    ]
    const restDeck = [cardBy('squiggle', 'purple', 'empty', 3)]
    const deck = [...drawTriple, ...restDeck]
    const users = [
      { id: 'u1', name: 'Alice', role: 'admin', score: 0, online: true },
      { id: 'u2', name: 'Bob', role: 'player', score: 0, online: true },
    ]

    const result = evaluateSetClaim(
      { board, deck, users, blockedPlayerIds: ['u2'], round: 1 },
      { playerId: 'u1', cardIds: [setCardA.id, setCardB.id, setCardC.id] },
    )

    assert.equal(result.outcome, 'valid_set')
    assert.equal(result.gameOver, false)
    assert.equal(result.round, 2)
    assert.deepEqual(result.blockedPlayerIds, [])
    assert.deepEqual(result.lastSet, { playerId: 'u1', playerName: 'Alice' })

    // Remaining 9 cards stay in relative order at indices 0..8; drawn 3 appended at 9..11
    assert.deepEqual(
      result.board.map((c) => c.id),
      [...others, ...drawTriple].map((c) => c.id),
    )
    assert.deepEqual(
      result.deck.map((c) => c.id),
      restDeck.map((c) => c.id),
    )

    // Score incremented only for claiming player; inputs untouched
    assert.equal(result.users.find((u) => u.id === 'u1').score, 1)
    assert.equal(result.users.find((u) => u.id === 'u2').score, 0)
    assert.equal(users[0].score, 0)
    assert.equal(board.length, 12)
    assert.equal(deck.length, 4)
  })

  it('valid set on 15-card board leaves 12 cards and draws 0 cards when a set still exists', () => {
    const set1 = [
      cardBy('squiggle', 'purple', 'empty', 1),
      cardBy('squiggle', 'purple', 'empty', 2),
      cardBy('squiggle', 'purple', 'empty', 3),
    ]
    const set2 = [
      cardBy('oval', 'red', 'solid', 1),
      cardBy('oval', 'red', 'solid', 2),
      cardBy('oval', 'red', 'solid', 3),
    ]
    const filler = NO_SET_12.slice(2, 11) // 9 cards
    const board = [...set1, ...set2, ...filler] // 15 cards
    const deck = [
      cardBy('diamond', 'green', 'empty', 1),
      cardBy('diamond', 'green', 'empty', 2),
      cardBy('diamond', 'green', 'empty', 3),
    ]
    const users = [
      { id: 'u1', name: 'Alice', role: 'admin', score: 2, online: true },
      { id: 'u2', name: 'Bob', role: 'player', score: 1, online: true },
    ]

    const result = evaluateSetClaim(
      { board, deck, users, blockedPlayerIds: [], round: 4 },
      { playerId: 'u1', cardIds: set1.map((c) => c.id) },
    )

    assert.equal(result.outcome, 'valid_set')
    assert.equal(result.board.length, 12)
    assert.equal(result.deck.length, 3)
    assert.deepEqual(
      result.board.map((c) => c.id),
      [...set2, ...filler].map((c) => c.id),
    )
    assert.equal(result.users.find((u) => u.id === 'u1').score, 3)
  })

  it('ensureSetOnBoard leaves inputs unmutated and returns hasSet=false when deck runs out', () => {
    const boardCopy = [...NO_SET_12]
    const deck = []
    const res = ensureSetOnBoard(boardCopy, deck)
    assert.equal(res.hasSet, false)
    assert.equal(res.board.length, 12)
    assert.notEqual(res.board, boardCopy)
  })
})

describe('SET blocking, scoring, timer, and game over', () => {
  const validSet = [
    cardBy('oval', 'red', 'solid', 1),
    cardBy('oval', 'red', 'solid', 2),
    cardBy('oval', 'red', 'solid', 3),
  ]
  const invalidTriple = [
    cardBy('oval', 'red', 'solid', 1),
    cardBy('oval', 'red', 'solid', 2),
    cardBy('oval', 'red', 'striped', 1),
  ]
  const boardWithSet = [...validSet, ...NO_SET_12.slice(2, 11)] // 12 cards

  const baseUsers = [
    { id: 'u1', name: 'Alice', role: 'admin', score: 0, online: true },
    { id: 'u2', name: 'Bob', role: 'player', score: 0, online: true },
    { id: 'u3', name: 'Carol', role: 'spectator', score: 0, online: true },
  ]

  it('ignores claims from spectators, already-blocked players, or malformed cardIds', () => {
    assert.deepEqual(
      evaluateSetClaim(
        { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 1 },
        { playerId: 'u3', cardIds: validSet.map((c) => c.id) },
      ),
      { outcome: 'ignored' },
    )
    assert.deepEqual(
      evaluateSetClaim(
        { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: ['u1'], round: 1 },
        { playerId: 'u1', cardIds: validSet.map((c) => c.id) },
      ),
      { outcome: 'ignored' },
    )
    assert.deepEqual(
      evaluateSetClaim(
        { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 1 },
        { playerId: 'u1', cardIds: [validSet[0].id, validSet[1].id] },
      ),
      { outcome: 'ignored' },
    )
  })

  it('ignores duplicate card IDs even when those cards are on the board', () => {
    const id0 = validSet[0].id
    const id1 = validSet[1].id

    assert.deepEqual(
      evaluateSetClaim(
        { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 1 },
        { playerId: 'u1', cardIds: [id0, id0, id0] },
      ),
      { outcome: 'ignored' },
    )
    assert.deepEqual(
      evaluateSetClaim(
        { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 1 },
        { playerId: 'u1', cardIds: [id0, id0, id1] },
      ),
      { outcome: 'ignored' },
    )
  })

  it('returns taken when a claimed card is no longer on the board', () => {
    const missingId = cardBy('squiggle', 'purple', 'empty', 3).id
    const res = evaluateSetClaim(
      { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 1 },
      { playerId: 'u1', cardIds: [validSet[0].id, validSet[1].id, missingId] },
    )
    assert.deepEqual(res, { outcome: 'taken', reason: 'taken' })
  })

  it('blocks player on invalid set and skips round when all online active players are blocked', () => {
    // First wrong guess: u1 blocked, u2 still active (spectator u3 ignored)
    const first = evaluateSetClaim(
      { board: boardWithSet, deck: [], users: baseUsers, blockedPlayerIds: [], round: 3 },
      { playerId: 'u1', cardIds: invalidTriple.map((c) => c.id) },
    )
    assert.equal(first.outcome, 'blocked')
    assert.equal(first.blockedRound, 3)
    assert.equal(first.round, 3)
    assert.deepEqual(first.blockedPlayerIds, ['u1'])

    // Second wrong guess by u2: all active players blocked -> round skipped
    const second = evaluateSetClaim(
      {
        board: first.board,
        deck: first.deck,
        users: first.users,
        blockedPlayerIds: first.blockedPlayerIds,
        round: first.round,
      },
      { playerId: 'u2', cardIds: invalidTriple.map((c) => c.id) },
    )
    assert.equal(second.outcome, 'round_skipped')
    assert.equal(second.blockedRound, 3)
    assert.equal(second.round, 4)
    assert.deepEqual(second.blockedPlayerIds, [])
    // Current behavior: board unchanged because a set already exists
    assert.deepEqual(
      second.board.map((c) => c.id),
      boardWithSet.map((c) => c.id),
    )
  })

  it('excludes offline players from areAllActivePlayersBlocked and returns false when none are online', () => {
    const usersWithOffline = [
      { id: 'u1', name: 'Alice', role: 'admin', score: 0, online: true },
      { id: 'u2', name: 'Bob', role: 'player', score: 0, online: false },
      { id: 'u3', name: 'Carol', role: 'spectator', score: 0, online: true },
    ]
    assert.equal(areAllActivePlayersBlocked(usersWithOffline, ['u1']), true)

    const allOffline = [
      { id: 'u1', name: 'Alice', role: 'admin', score: 0, online: false },
      { id: 'u2', name: 'Bob', role: 'player', score: 0, online: false },
      { id: 'u3', name: 'Carol', role: 'spectator', score: 0, online: true },
    ]
    assert.equal(areAllActivePlayersBlocked(allOffline, []), false)
    assert.equal(areAllActivePlayersBlocked(allOffline, ['u1', 'u2']), false)
  })

  it('resolveAllBlocked advances round, clears blockedPlayerIds, and checks game over', () => {
    const res = resolveAllBlocked({
      board: boardWithSet,
      deck: [],
      users: baseUsers,
      round: 2,
    })
    assert.equal(res.outcome, 'round_skipped')
    assert.equal(res.gameOver, false)
    assert.equal(res.round, 3)
    assert.deepEqual(res.blockedPlayerIds, [])

    const overRes = resolveAllBlocked({
      board: NO_SET_12,
      deck: [],
      users: baseUsers,
      round: 2,
    })
    assert.equal(overRes.outcome, 'blocked_game_over')
    assert.equal(overRes.gameOver, true)
    assert.equal(overRes.round, 3)
    assert.deepEqual(overRes.blockedPlayerIds, [])
  })

  it('triggers game_over and returns ranked users when final set is claimed with empty deck', () => {
    const users = [
      { id: 'u1', name: 'Alice', role: 'admin', score: 1, online: true },
      { id: 'u2', name: 'Bob', role: 'player', score: 3, online: true },
      { id: 'u3', name: 'Carol', role: 'spectator', score: 0, online: true },
    ]
    // Removing validSet leaves NO_SET_12.slice(2, 11) (9 cards with no set) and empty deck
    const res = evaluateSetClaim(
      { board: boardWithSet, deck: [], users, blockedPlayerIds: [], round: 5 },
      { playerId: 'u1', cardIds: validSet.map((c) => c.id) },
    )
    assert.equal(res.outcome, 'game_over')
    assert.equal(res.gameOver, true)
    assert.deepEqual(
      res.rankedUsers.map((u) => ({ id: u.id, score: u.score })),
      [
        { id: 'u2', score: 3 },
        { id: 'u1', score: 2 },
      ],
    )
  })

  it('incrementPlayerScore and rankPlayersByScore are pure', () => {
    const users = [
      { id: 'a', role: 'admin', score: 1 },
      { id: 'b', role: 'player', score: 4 },
      { id: 'c', role: 'player', score: 2 },
      { id: 's', role: 'spectator', score: 0 },
    ]
    const inc = incrementPlayerScore(users, 'a', 1)
    assert.equal(users[0].score, 1)
    assert.equal(inc[0].score, 2)

    const ranked = rankPlayersByScore(users)
    assert.deepEqual(
      ranked.map((u) => u.id),
      ['b', 'c', 'a'],
    )
    assert.deepEqual(
      users.map((u) => u.id),
      ['a', 'b', 'c', 's'],
    )
  })

  it('dealTimerCards reports cardsAdded count, handles gameOver, and adds 0 cards on empty deck', () => {
    const draw = [
      cardBy('oval', 'red', 'solid', 3),
      cardBy('squiggle', 'purple', 'empty', 1),
      cardBy('squiggle', 'purple', 'empty', 2),
    ]
    const res = dealTimerCards(NO_SET_12, draw)
    assert.equal(res.gameOver, false)
    assert.equal(res.cardsAdded, 3)
    assert.equal(res.board.length, 15)
    assert.equal(res.deck.length, 0)
    assert.deepEqual(res.blockedPlayerIds, [])
    assert.deepEqual(
      res.board.slice(12).map((c) => c.id),
      draw.map((c) => c.id),
    )

    // Deck ends with no set on board -> gameOver true
    const noSetDraw = [
      cardBy('diamond', 'green', 'solid', 1),
      cardBy('diamond', 'green', 'solid', 2),
      cardBy('diamond', 'green', 'striped', 1),
    ]
    const overRes = dealTimerCards(NO_SET_12, noSetDraw)
    assert.equal(overRes.gameOver, true)
    assert.equal(overRes.cardsAdded, 3)
    assert.equal(overRes.board.length, 15)

    // Empty deck with set on board -> 0 cards added, gameOver false
    const emptyRes = dealTimerCards(boardWithSet, [])
    assert.equal(emptyRes.gameOver, false)
    assert.equal(emptyRes.cardsAdded, 0)
    assert.deepEqual(
      emptyRes.board.map((c) => c.id),
      boardWithSet.map((c) => c.id),
    )
    assert.deepEqual(emptyRes.blockedPlayerIds, [])

    // Empty deck with no set on board -> 0 cards added, gameOver true
    const emptyOverRes = dealTimerCards(NO_SET_12, [])
    assert.equal(emptyOverRes.gameOver, true)
    assert.equal(emptyOverRes.cardsAdded, 0)
  })
})
