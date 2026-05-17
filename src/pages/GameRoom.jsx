import { useState, useEffect, useCallback, useRef } from 'react'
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

const HOW_TO_PLAY = [
  {
    icon: '🃏',
    title: 'Мета',
    text: 'Знайди 3 картки, де кожна з 4 властивостей або однакова у всіх, або різна у всіх.',
  },
  {
    icon: '🔷',
    title: 'Властивості',
    text: 'Форма · Колір · Заповнення · Кількість',
  },
  {
    icon: '✅',
    title: 'Приклад Сету',
    text: '1 червоний овал (суцільний) · 2 зелені ромби (смугасті) · 3 фіолетові squiggle (пусті)',
  },
  {
    icon: '🖱️',
    title: 'Керування',
    text: 'ЛКМ — вибрати картку · ПКМ — скинути вибір',
  },
]

function LobbyView({ roomId, players, myRole, onStartGame }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <p className="text-indigo-300/60 text-sm uppercase tracking-widest mb-1">Кімната</p>
          <h1 className="text-4xl font-black text-white font-mono tracking-widest">{roomId}</h1>
        </div>

        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
          {/* Players list */}
          <div>
            <h2 className="text-white/50 text-xs uppercase tracking-widest mb-3 font-medium">
              Гравці ({players.length})
            </h2>
            <ul className="flex flex-col gap-2">
              {players.map(p => <PlayerRow key={p.id} player={p} />)}
            </ul>
          </div>

          <div className="border-t border-white/10" />

          {/* How to play */}
          <div>
            <h2 className="text-white/50 text-xs uppercase tracking-widest mb-3 font-medium">
              Як грати
            </h2>
            <div className="flex flex-col gap-3">
              {HOW_TO_PLAY.map(({ icon, title, text }) => (
                <div key={title} className="flex gap-3">
                  <span className="text-lg leading-tight shrink-0 mt-0.5">{icon}</span>
                  <div>
                    <p className="text-white/70 text-sm font-semibold leading-tight">{title}</p>
                    <p className="text-white/40 text-xs mt-0.5 leading-relaxed">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10" />

          {/* Start / waiting */}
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
            <div className="text-center py-2">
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

function GameView({ roomId, players, boardCards, selectedCards, setResult, myRole, onCardClick, onLeave, onClearSelection }) {
  const isInteractive = myRole !== 'spectator' && selectedCards.length < 3

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      <ScorePanel players={players} roomId={roomId} onLeave={onLeave} />

      <main
        className="max-w-5xl mx-auto px-4 py-6 relative"
        onContextMenu={e => { e.preventDefault(); onClearSelection() }}
      >
        {myRole === 'spectator' && (
          <p className="mb-4 text-center text-xs text-white/30 uppercase tracking-widest">
            Режим перегляду
          </p>
        )}

        {/* "SET!" success popup */}
        <AnimatePresence>
          {setResult === 'correct' && (
            <motion.div
              key="set-popup"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0,  scale: 1   }}
              exit={{    opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-green-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-green-500/40 flex items-center gap-2"
            >
              <span>SET!</span>
              <span className="text-lg">🎉</span>
            </motion.div>
          )}
          {setResult === 'incorrect' && (
            <motion.div
              key="wrong-popup"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0,  scale: 1   }}
              exit={{    opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-red-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-red-500/40 flex items-center gap-2"
            >
              <span>Не Сет</span>
              <span className="text-lg">❌</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/*
          No transformStyle:preserve-3d on children — it breaks SVG clipPath rendering
          inside composited 3D layers, causing stripe artifacts on scale.
          Scale is handled here via Framer Motion animate, not CSS scale classes.
        */}
        <motion.div
          layout
          className="grid grid-cols-3 sm:grid-cols-4 gap-3"
          style={{ perspective: '1200px' }}
        >
          {/* popLayout removes exiting cards from grid flow immediately, so the
              grid never has more than boardCards.length items at once. Without
              this, the 220ms exit animation would keep 3 ghost cards in the DOM,
              creating a 15-item grid with a broken, stretched incomplete last row. */}
          <AnimatePresence mode="popLayout">
            {boardCards.map((card, i) => {
              const isSelected  = selectedCards.includes(card.id)
              const isCorrect   = isSelected && setResult === 'correct'
              const isIncorrect = isSelected && setResult === 'incorrect'

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, rotateX: -80, scale: 0.82, y: 16 }}
                  animate={{
                    opacity:  1,
                    rotateX:  0,
                    y:        0,
                    scale:    isCorrect ? 1.1 : isSelected ? 1.06 : 1,
                    // GPU-composited green glow — no 3D context needed
                    filter:   isCorrect
                      ? 'drop-shadow(0 0 12px rgb(74 222 128 / 0.9))'
                      : 'drop-shadow(0 0 0px transparent)',
                    // Shake keyframes for wrong set
                    x:        isIncorrect ? [0, -9, 9, -6, 6, -3, 3, 0] : 0,
                  }}
                  exit={{ opacity: 0, scale: 0.6, y: -18, transition: { duration: 0.22 } }}
                  transition={{
                    // Entrance stagger only — scale/filter react immediately
                    rotateX: { type: 'spring', stiffness: 310, damping: 24, delay: i * 0.04 },
                    y:       { type: 'spring', stiffness: 310, damping: 24, delay: i * 0.04 },
                    opacity: { duration: 0.25, delay: i * 0.04 },
                    scale:   { type: 'spring', stiffness: 320, damping: 22 },
                    filter:  { duration: 0.2 },
                    x:       { duration: 0.38 },
                  }}
                >
                  <Card
                    {...card}
                    isSelected={isSelected}
                    isClickable={isInteractive}
                    onClick={() => onCardClick(card.id)}
                  />
                </motion.div>
              )
            })}
          </AnimatePresence>
        </motion.div>

        <p className="mt-5 text-center text-sm text-white/40 h-5">
          {myRole === 'spectator'
            ? null
            : setResult === 'correct'
            ? null
            : selectedCards.length === 3
            ? 'Перевіряємо сет…'
            : selectedCards.length > 0
            ? `Вибрано: ${selectedCards.length} / 3  ·  ПКМ — скинути`
            : 'Натисни на картку, щоб вибрати  ·  потрібно 3'}
        </p>
      </main>
    </div>
  )
}

// Generates replacement cards after a set is found (mock only)
let _nextId = 100
function generateNewCards(n) {
  const shapes   = ['oval', 'diamond', 'squiggle']
  const colors   = ['red', 'green', 'purple']
  const shadings = ['solid', 'striped', 'empty']
  const counts   = [1, 2, 3]
  return Array.from({ length: n }, () => ({
    id:      `card-new-${_nextId++}`,
    shape:   shapes[Math.floor(Math.random() * 3)],
    color:   colors[Math.floor(Math.random() * 3)],
    shading: shadings[Math.floor(Math.random() * 3)],
    count:   counts[Math.floor(Math.random() * 3)],
  }))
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
  const [setResult,     setSetResult]     = useState(null) // null | 'correct' | 'incorrect'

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

  // Prevents double-fire from React StrictMode (which calls state updaters twice)
  // and any accidental rapid re-invocation while the mock timeout is in-flight.
  const checkingRef = useRef(false)

  const emitCheckSet = useCallback((cardIds) => {
    if (checkingRef.current) return
    checkingRef.current = true

    // TODO: socket.emit('check_set', { roomId, cardIds })

    // Mock: always treat as correct and replace the 3 cards
    setSetResult('correct')
    setTimeout(() => {
      // TODO: socket.on('board_updated', ({ cards }) => { setBoardCards(cards); setSelectedCards([]) })
      setBoardCards(prev => [
        ...prev.filter(c => !cardIds.includes(c.id)),
        ...generateNewCards(3),
      ])
      setSelectedCards([])
      setSetResult(null)
      checkingRef.current = false
    }, 800)

    // TODO: socket.on('set_incorrect', () => {
    //   setSetResult('incorrect')
    //   setTimeout(() => { setSelectedCards([]); setSetResult(null); checkingRef.current = false }, 700)
    // })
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
    if (selectedCards.length >= 3) return

    // Compute next selection synchronously so emitCheckSet is called as a plain
    // side-effect (not inside a state updater). React StrictMode calls state
    // updaters twice; calling emitCheckSet inside one would double-add cards.
    const next = selectedCards.includes(cardId)
      ? selectedCards.filter(id => id !== cardId)
      : [...selectedCards, cardId]

    setSelectedCards(next)
    if (next.length === 3) emitCheckSet(next)
  }, [myRole, selectedCards, emitCheckSet])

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
      setResult={setResult}
      myRole={myRole}
      onCardClick={handleCardClick}
      onLeave={emitLeave}
      onClearSelection={handleClearSelection}
    />
  )
}
