'use strict'

const express        = require('express')
const http           = require('http')
const path           = require('path')
const { Server }     = require('socket.io')
const { generateDeck, isSet, boardHasSet } = require('./gameLogic')

// ── App setup ─────────────────────────────────────────────────────────────────

const app    = express()
const server = http.createServer(app)

const isProd = process.env.NODE_ENV === 'production'

const io = new Server(server, {
  cors: isProd ? false : {
    origin:  process.env.CLIENT_URL ?? 'http://localhost:5173',
    methods: ['GET', 'POST'],
  },
})

if (isProd) {
  const distDir = path.join(__dirname, '../dist')
  app.use(express.static(distDir))
  app.get('/health', (_, res) =>
    res.json({ status: 'ok', rooms: rooms.size, uptime: process.uptime() })
  )
  app.get('*', (_, res) => res.sendFile(path.join(distDir, 'index.html')))
} else {
  app.get('/health', (_, res) =>
    res.json({ status: 'ok', rooms: rooms.size, uptime: process.uptime() })
  )
}

// ── In-memory store ───────────────────────────────────────────────────────────
// Map<roomId: string, Room>
//
// Room shape:
// {
//   id:           string          — 5-char uppercase code
//   status:       'waiting' | 'playing' | 'finished'
//   adminId:      string          — socket.id of the admin
//   users:        User[]          — all connected users
//   deck:         Card[]          — remaining draw pile
//   board:        Card[]          — face-up cards (≥12 while sets exist)
//   lastActivity: number          — Date.now() timestamp for stale cleanup
// }
//
// User shape: { id, name, role: 'admin'|'player'|'spectator', score }
// Card shape: { id, shape, color, shading, count }

const rooms = new Map()

// ── Pure helpers ──────────────────────────────────────────────────────────────

function generateRoomId() {
  // Avoid visually ambiguous characters (I, O, 0, 1)
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let id = ''
  for (let i = 0; i < 5; i++) id += chars[Math.floor(Math.random() * chars.length)]
  return id
}

function uniqueRoomId() {
  let id
  do { id = generateRoomId() } while (rooms.has(id))
  return id
}

/** Returns the subset of room data the client is allowed to see (no full deck). */
function roomSnapshot(room) {
  return {
    id:               room.id,
    status:           room.status,
    adminId:          room.adminId,
    users:            room.users,
    board:            room.board,
    deckSize:         room.deck.length,
    blockedPlayerIds: room.blockedPlayerIds ?? [],
    round:            room.round ?? 0,
  }
}

/**
 * If the current board has no valid set, draw 3 more cards from the deck
 * and repeat until a set exists or the deck is exhausted.
 * Returns true if a set still exists, false = game over.
 */
function ensureSetOnBoard(room) {
  while (!boardHasSet(room.board) && room.deck.length > 0) {
    room.board.push(...room.deck.splice(0, 3))
  }
  return boardHasSet(room.board)
}

const ROUND_TIMEOUT_MS = 3 * 60 * 1000

/**
 * Starts (or restarts) a 3-minute inactivity timer for the room.
 * If nobody finds a set in time, 3 cards are added and all players are unblocked.
 */
function startRoundTimer(room) {
  clearTimeout(room.roundTimer)
  room.roundTimer = setTimeout(() => {
    if (room.status !== 'playing') return

    if (room.deck.length > 0) {
      room.board.push(...room.deck.splice(0, 3))
      const gameStillOn = ensureSetOnBoard(room)
      if (!gameStillOn) {
        room.status = 'finished'
        io.to(room.id).emit('game_over', {
          users: [...room.users].sort((a, b) => b.score - a.score),
        })
        console.log(`[${room.id}] game over (timer)`)
        return
      }
    }

    room.blockedPlayerIds = []
    room.lastActivity = Date.now()
    startRoundTimer(room)

    io.to(room.id).emit('cards_added', {
      board:    room.board,
      deckSize: room.deck.length,
    })
    console.log(`[${room.id}] +3 cards (3 min timer), board=${room.board.length}, deck=${room.deck.length}`)
  }, ROUND_TIMEOUT_MS)
}

// ── Socket.io event handlers ──────────────────────────────────────────────────

io.on('connection', (socket) => {

  // ── create_room ─────────────────────────────────────────────────────────────
  // Payload: { playerName: string }
  // Creates a new room, emits 'room_joined' back to caller.
  socket.on('create_room', ({ playerName } = {}) => {
    const name = playerName?.trim()
    if (!name) return socket.emit('error', { message: 'Вкажи своє ім\'я.' })

    const roomId = uniqueRoomId()
    const room = {
      id:           roomId,
      status:       'waiting',
      adminId:      socket.id,
      users:        [{ id: socket.id, name, role: 'admin', score: 0 }],
      deck:         [],
      board:        [],
      lastActivity: Date.now(),
    }
    rooms.set(roomId, room)
    socket.join(roomId)
    socket.data.roomId = roomId

    socket.emit('room_joined', { role: 'admin', room: roomSnapshot(room) })
    console.log(`[${roomId}] created by "${name}" (${socket.id})`)
  })

  // ── join_room ────────────────────────────────────────────────────────────────
  // Payload: { roomId: string, playerName: string }
  // Assigns role based on current room state, emits 'room_joined' to caller
  // and 'room_updated' to everyone else in the room.
  socket.on('join_room', ({ roomId, playerName } = {}) => {
    const name = playerName?.trim()
    if (!name) return socket.emit('error', { message: 'Вкажи своє ім\'я.' })

    const rid  = roomId?.trim().toUpperCase()
    const room = rooms.get(rid)
    if (!room) return socket.emit('error', { message: `Кімнату "${rid}" не знайдено.` })

    // Reconnect: socket already registered (e.g. page refresh)
    const existing = room.users.find(u => u.id === socket.id)
    if (existing) {
      socket.join(rid)
      socket.data.roomId = rid
      return socket.emit('room_joined', { role: existing.role, room: roomSnapshot(room) })
    }

    // Spectator if game already started OR active player slots are full (max 4)
    const activePlayers = room.users.filter(u => u.role !== 'spectator').length
    const role = (room.status !== 'waiting' || activePlayers >= 4) ? 'spectator' : 'player'

    room.users.push({ id: socket.id, name, role, score: 0 })
    room.lastActivity = Date.now()
    socket.join(rid)
    socket.data.roomId = rid

    socket.emit('room_joined', { role, room: roomSnapshot(room) })
    socket.to(rid).emit('room_updated', { users: room.users })
    console.log(`[${rid}] "${name}" joined as ${role}`)
  })

  // ── get_rooms ─────────────────────────────────────────────────────────────
  // No payload.  Returns the list of waiting rooms for the lobby.
  socket.on('get_rooms', () => {
    const list = []
    for (const room of rooms.values()) {
      if (room.status === 'waiting') {
        list.push({
          id:          room.id,
          playerCount: room.users.length,
          maxPlayers:  4,
        })
      }
    }
    socket.emit('rooms_list', list)
  })

  // ── start_game ───────────────────────────────────────────────────────────────
  // No payload (server reads room from socket.data).
  // Only the admin of a waiting room can start. Requires ≥2 active players.
  socket.on('start_game', () => {
    const room = rooms.get(socket.data.roomId)
    if (!room)                            return
    if (room.adminId !== socket.id)       return
    if (room.status  !== 'waiting')       return

    const activePlayers = room.users.filter(u => u.role !== 'spectator').length
    if (activePlayers < 2)                return

    const deck   = generateDeck()
    room.board   = deck.splice(0, 12)
    room.deck    = deck
    room.status  = 'playing'
    room.blockedPlayerIds = []
    room.round   = 1
    room.lastActivity = Date.now()

    ensureSetOnBoard(room)
    startRoundTimer(room)

    io.to(room.id).emit('game_started', { room: roomSnapshot(room) })
    console.log(`[${room.id}] game started — board: ${room.board.length}, deck: ${room.deck.length}`)
  })

  // ── check_set ────────────────────────────────────────────────────────────────
  // Payload: { cardIds: [number, number, number] }
  // Round-based: wrong guess blocks the player for the rest of the round.
  // When all active players are blocked, the round is skipped (new round starts).
  socket.on('check_set', ({ cardIds } = {}) => {
    const room = rooms.get(socket.data.roomId)
    if (!room || room.status !== 'playing') return

    const user = room.users.find(u => u.id === socket.id)
    if (!user || user.role === 'spectator') return
    if (!Array.isArray(cardIds) || cardIds.length !== 3) return
    if (room.blockedPlayerIds.includes(socket.id)) return

    const cards = cardIds.map(id => room.board.find(c => c.id === id)).filter(Boolean)

    if (cards.length !== 3) {
      return socket.emit('set_invalid', { reason: 'taken' })
    }

    if (!isSet(...cards)) {
      room.blockedPlayerIds.push(socket.id)
      socket.emit('set_blocked', { round: room.round })

      const activePlayers = room.users.filter(u => u.role !== 'spectator')
      const allBlocked = activePlayers.every(u => room.blockedPlayerIds.includes(u.id))

      if (allBlocked) {
        room.blockedPlayerIds = []
        room.round++
        room.lastActivity = Date.now()
        const gameStillOn = ensureSetOnBoard(room)
        if (!gameStillOn) {
          room.status = 'finished'
          io.to(room.id).emit('game_over', {
            users: [...room.users].sort((a, b) => b.score - a.score),
          })
          console.log(`[${room.id}] game over`)
          return
        }
        io.to(room.id).emit('round_skipped', { room: roomSnapshot(room) })
        console.log(`[${room.id}] round skipped — new round: ${room.round}`)
      }
      return
    }

    // ── Valid set ─────────────────────────────────────────────────────────────

    room.board = room.board.filter(c => !cardIds.includes(c.id))
    room.board.push(...room.deck.splice(0, 3))
    user.score++
    room.blockedPlayerIds = []
    room.round++
    room.lastActivity = Date.now()

    const gameStillOn = ensureSetOnBoard(room)

    if (!gameStillOn) {
      room.status = 'finished'
      io.to(room.id).emit('game_over', {
        users: [...room.users].sort((a, b) => b.score - a.score),
      })
      console.log(`[${room.id}] game over`)
      return
    }

    startRoundTimer(room)

    io.to(room.id).emit('board_updated', {
      board:    room.board,
      users:    room.users,
      deckSize: room.deck.length,
      round:    room.round,
      lastSet: {
        playerId:   socket.id,
        playerName: user.name,
      },
    })
  })

  // ── leave_room (explicit navigation) ────────────────────────────────────────
  socket.on('leave_room', () => handleLeave(socket))

  // ── disconnect ───────────────────────────────────────────────────────────────
  socket.on('disconnect', () => handleLeave(socket))
})

// ── Shared leave logic ────────────────────────────────────────────────────────

function handleLeave(socket) {
  const roomId = socket.data.roomId
  if (!roomId) return                          // not in any room

  const room = rooms.get(roomId)
  if (!room) return

  delete socket.data.roomId
  socket.leave(roomId)

  const leavingUser = room.users.find(u => u.id === socket.id)
  room.users             = room.users.filter(u => u.id !== socket.id)
  room.blockedPlayerIds  = (room.blockedPlayerIds ?? []).filter(id => id !== socket.id)

  console.log(`[${roomId}] "${leavingUser?.name}" left — ${room.users.length} remaining`)

  // Delete the room when it becomes empty (critical for memory safety)
  if (room.users.length === 0) {
    clearTimeout(room.roundTimer)
    rooms.delete(roomId)
    console.log(`[${roomId}] deleted — empty`)
    return
  }

  // End the game if fewer than 2 active players remain
  if (room.status === 'playing') {
    const activePlayers = room.users.filter(u => u.role !== 'spectator')
    if (activePlayers.length < 2) {
      room.status = 'finished'
      clearTimeout(room.roundTimer)
      io.to(roomId).emit('game_over', {
        users: [...room.users].sort((a, b) => b.score - a.score),
      })
      console.log(`[${roomId}] game over — only ${activePlayers.length} active player(s) left`)
      return
    }
  }

  // Re-assign admin if the admin left
  if (room.adminId === socket.id) {
    // Prefer an active player; fall back to anyone
    const next = room.users.find(u => u.role === 'player') ?? room.users[0]
    next.role    = 'admin'
    room.adminId = next.id
    console.log(`[${roomId}] new admin: "${next.name}"`)
  }

  io.to(roomId).emit('room_updated', { users: room.users })
}

// ── Stale-room cleanup (belt-and-suspenders) ──────────────────────────────────
// Rooms where all players disconnected without an explicit leave_room event
// (e.g. crash, browser kill) are caught here.  Runs every 30 minutes and
// removes any room with no activity in the last 2 hours.

const TWO_HOURS = 2 * 60 * 60 * 1000

setInterval(() => {
  const cutoff = Date.now() - TWO_HOURS
  let removed  = 0
  for (const [id, room] of rooms) {
    if (room.lastActivity < cutoff) {
      clearTimeout(room.roundTimer)
      rooms.delete(id)
      removed++
    }
  }
  if (removed > 0) console.log(`[cleanup] removed ${removed} stale room(s), ${rooms.size} remaining`)
}, 30 * 60 * 1000)

// ── Start ─────────────────────────────────────────────────────────────────────

const PORT = Number(process.env.PORT ?? 3001)
server.listen(PORT, () => console.log(`Set server listening on :${PORT}`))
