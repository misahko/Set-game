import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import Card from '../components/Card'

// ─── Debug switch ─────────────────────────────────────────────────────────────
// Change this to test different perspectives without a real server.
const DEBUG_ROLE = 'admin' // 'admin' | 'player' | 'spectator'

// ─── Mock data ────────────────────────────────────────────────────────────────
const MOCK_PLAYERS = [
  { id: 'p1', name: 'Олексій', role: 'admin',     score: 4 },
  { id: 'p2', name: 'Марія',   role: 'player',    score: 2 },
  { id: 'p3', name: 'Іван',    role: 'spectator', score: 0 },
]

const MOCK_BOARD_CARDS = [
  { id: 'c0',  shape: 'oval',     color: 'red',    shading: 'solid',   count: 1 },
  { id: 'c1',  shape: 'oval',     color: 'green',  shading: 'striped', count: 2 },
  { id: 'c2',  shape: 'oval',     color: 'purple', shading: 'empty',   count: 3 },
  { id: 'c3',  shape: 'diamond',  color: 'red',    shading: 'empty',   count: 2 },
  { id: 'c4',  shape: 'diamond',  color: 'green',  shading: 'solid',   count: 3 },
  { id: 'c5',  shape: 'diamond',  color: 'purple', shading: 'striped', count: 1 },
  { id: 'c6',  shape: 'squiggle', color: 'red',    shading: 'striped', count: 3 },
  { id: 'c7',  shape: 'squiggle', color: 'green',  shading: 'empty',   count: 1 },
  { id: 'c8',  shape: 'squiggle', color: 'purple', shading: 'solid',   count: 2 },
  { id: 'c9',  shape: 'oval',     color: 'red',    shading: 'striped', count: 3 },
  { id: 'c10', shape: 'diamond',  color: 'green',  shading: 'empty',   count: 1 },
  { id: 'c11', shape: 'squiggle', color: 'purple', shading: 'striped', count: 2 },
]

// ─── Shared UI atoms ──────────────────────────────────────────────────────────

const ROLE_STYLES = {
  admin:     'bg-amber-500/20 text-amber-300 border-amber-500/30',
  player:    'bg-indigo-500/20 text-indigo-300 border-indigo-500/30',
  spectator: 'bg-slate-500/20 text-slate-400 border-slate-500/30',
}
const ROLE_LABELS = { admin: 'Адмін', player: 'Гравець', spectator: 'Глядач' }

function RoleBadge({ role }) {
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${ROLE_STYLES[role]}`}>
      {ROLE_LABELS[role]}
    </span>
  )
}

// ─── Lobby view ───────────────────────────────────────────────────────────────

function PlayerRow({ player }) {
  return (
    <li className="flex items-center gap-3 py-2.5 px-3 rounded-xl bg-white/5 border border-white/10">
      <div className="w-8 h-8 rounded-full bg-indigo-600/40 flex items-center justify-center text-white font-bold text-sm shrink-0">
        {player.name[0]}
      </div>
      <span className="flex-1 text-white font-medium truncate">{player.name}</span>
      <RoleBadge role={player.role} />
    </li>
  )
}

function LobbyView({ roomId, players, myRole, onStartGame }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <p className="text-indigo-300/60 text-sm uppercase tracking-widest mb-1">Кімната</p>
          <h1 className="text-4xl font-black text-white font-mono tracking-widest">{roomId}</h1>
        </div>

        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl">
          <h2 className="text-white/50 text-xs uppercase tracking-widest mb-4 font-medium">
            Гравці ({players.length})
          </h2>

          <ul className="flex flex-col gap-2 mb-6">
            {players.map(p => <PlayerRow key={p.id} player={p} />)}
          </ul>

          {myRole === 'admin' ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={onStartGame}
              className="w-full py-4 rounded-xl text-lg font-black bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30 transition-colors"
            >
              Почати гру
            </motion.button>
          ) : (
            <div className="text-center py-4">
              <p className="text-white/40 text-sm">
                {myRole === 'spectator' ? 'Ви спостерігаєте за грою' : 'Очікуємо адміністратора...'}
              </p>
              <div className="flex justify-center gap-1.5 mt-3">
                {[0, 1, 2].map(i => (
                  <div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Game view ────────────────────────────────────────────────────────────────

function ScorePanel({ players, roomId, onLeave }) {
  return (
    <header className="bg-slate-900/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
        <span className="text-white/30 font-mono text-xs shrink-0 hidden sm:block">{roomId}</span>

        <div className="flex-1 flex items-center gap-4 overflow-x-auto">
          {players.map(p => (
            <div key={p.id} className="flex items-center gap-1.5 shrink-0">
              <div className="w-6 h-6 rounded-full bg-indigo-600/50 flex items-center justify-center text-white text-xs font-bold">
                {p.name[0]}
              </div>
              <span className="text-white/80 text-sm font-medium whitespace-nowrap">{p.name}</span>
              <span className="text-indigo-400 font-black text-sm">{p.score}</span>
            </div>
          ))}
        </div>

        <button
          onClick={onLeave}
          className="shrink-0 px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white border border-white/10 hover:border-white/30 rounded-lg transition-all"
        >
          Вийти
        </button>
      </div>
    </header>
  )
}

function GameView({ roomId, players, boardCards, selectedCards, myRole, onCardClick, onLeave, onClearSelection }) {
  // Spectators can never interact; players are locked once 3 cards are picked.
  const isInteractive = myRole !== 'spectator' && selectedCards.length < 3

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      <ScorePanel players={players} roomId={roomId} onLeave={onLeave} />

      {/* Right-click anywhere in the play area clears the current selection */}
      <main
        className="max-w-5xl mx-auto px-4 py-6"
        onContextMenu={e => { e.preventDefault(); onClearSelection() }}
      >
        {myRole === 'spectator' && (
          <p className="mb-4 text-center text-xs text-white/30 uppercase tracking-widest">
            Режим перегляду
          </p>
        )}

        {/*
          perspective on the grid enables the 3-D rotateX flip for each card.
          motion.div layout on the grid animates card positions when the grid
          reflows after 3 cards are replaced.
          AnimatePresence tracks mount/unmount for enter/exit animations.
        */}
        <motion.div
          layout
          className="grid grid-cols-3 sm:grid-cols-4 gap-3"
          style={{ perspective: '1200px' }}
        >
          <AnimatePresence>
            {boardCards.map((card, i) => (
              <motion.div
                key={card.id}
                layout
                // Entrance: card flies in from above, rotating from face-down to face-up
                initial={{ opacity: 0, rotateX: -80, scale: 0.85, y: 12 }}
                animate={{ opacity: 1, rotateX: 0, scale: 1, y: 0 }}
                // Exit: card shrinks and fades upward when removed after a set
                exit={{ opacity: 0, scale: 0.55, y: -20, transition: { duration: 0.22 } }}
                transition={{
                  type: 'spring',
                  stiffness: 310,
                  damping: 24,
                  delay: i * 0.04,  // stagger so cards appear one after another
                }}
                style={{ transformStyle: 'preserve-3d' }}
              >
                <Card
                  {...card}
                  isSelected={selectedCards.includes(card.id)}
                  isClickable={isInteractive}
                  onClick={() => onCardClick(card.id)}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>

        <p className="mt-5 text-center text-sm text-white/40 h-5">
          {myRole === 'spectator'
            ? null
            : selectedCards.length === 3
            ? 'Перевіряємо сет…'
            : selectedCards.length > 0
            ? `Вибрано: ${selectedCards.length} / 3 · ПКМ — скинути`
            : null}
        </p>
      </main>
    </div>
  )
}

// ─── Root component ───────────────────────────────────────────────────────────

export default function GameRoom() {
  const { roomId } = useParams()
  const navigate   = useNavigate()

  const [roomStatus,    setRoomStatus]    = useState('waiting') // 'waiting' | 'playing'
  const [myRole,        setMyRole]        = useState(DEBUG_ROLE)
  const [players,       setPlayers]       = useState(MOCK_PLAYERS)
  const [boardCards,    setBoardCards]    = useState(MOCK_BOARD_CARDS)
  const [selectedCards, setSelectedCards] = useState([])

  useEffect(() => {
    // TODO: const socket = io(SERVER_URL)
    // TODO: socket.emit('join_room', { roomId })

    // TODO: socket.on('room_state', ({ status, players, myRole }) => {
    //   setRoomStatus(status)
    //   setPlayers(players)
    //   setMyRole(myRole)
    // })

    // TODO: socket.on('game_started', () => {
    //   setRoomStatus('playing')
    // })

    // TODO: socket.on('board_updated', ({ cards }) => {
    //   setBoardCards(cards)   ← Framer Motion will animate card positions automatically
    //   setSelectedCards([])
    // })

    // TODO: socket.on('player_scored', ({ players }) => {
    //   setPlayers(players)
    // })

    // TODO: socket.on('set_invalid', () => {
    //   setSelectedCards([])  ← shake feedback could be added here
    // })

    return () => {
      // TODO: socket.emit('leave_room', { roomId })
      // TODO: socket.disconnect()
    }
  }, [roomId])

  // ─── Socket emit stubs ────────────────────────────────────────────────────────

  const emitStartGame = useCallback(() => {
    // TODO: socket.emit('start_game', { roomId })
    setRoomStatus('playing')
  }, [roomId])

  const emitCheckSet = useCallback((cardIds) => {
    // TODO: socket.emit('check_set', { roomId, cardIds })
    console.log('[mock] check_set →', cardIds)
    // Mock: server would respond with board_updated or set_invalid
    setTimeout(() => setSelectedCards([]), 800)
  }, [roomId])

  const emitLeave = useCallback(() => {
    // TODO: socket.emit('leave_room', { roomId })
    navigate('/')
  }, [roomId, navigate])

  const handleClearSelection = useCallback(() => {
    if (myRole === 'spectator' || selectedCards.length === 0) return
    setSelectedCards([])
  }, [myRole, selectedCards.length])

  // ─── Card selection ───────────────────────────────────────────────────────────

  const handleCardClick = useCallback((cardId) => {
    if (myRole === 'spectator') return
    if (selectedCards.length >= 3) return // locked while waiting for server

    setSelectedCards(prev => {
      // Toggle deselection before 3 are picked
      if (prev.includes(cardId)) return prev.filter(id => id !== cardId)

      const next = [...prev, cardId]
      if (next.length === 3) emitCheckSet(next)
      return next
    })
  }, [myRole, selectedCards.length, emitCheckSet])

  // ─── Render ───────────────────────────────────────────────────────────────────

  if (roomStatus === 'waiting') {
    return (
      <LobbyView
        roomId={roomId}
        players={players}
        myRole={myRole}
        onStartGame={emitStartGame}
      />
    )
  }

  return (
    <GameView
      roomId={roomId}
      players={players}
      boardCards={boardCards}
      selectedCards={selectedCards}
      myRole={myRole}
      onCardClick={handleCardClick}
      onLeave={emitLeave}
      onClearSelection={handleClearSelection}
    />
  )
}
