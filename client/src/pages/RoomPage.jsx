import { useParams, useNavigate } from 'react-router-dom'
import { useEffect } from 'react'

// TODO: підключити socket.io тут:
//   const socket = io(SERVER_URL)
//   socket.emit('join_room', { roomId, playerName })
//   socket.on('room_state', (state) => setRoomState(state))
//   socket.on('game_start', () => navigate(`/game/${roomId}`))

export default function RoomPage() {
  const { roomId } = useParams()
  const navigate = useNavigate()

  useEffect(() => {
    // TODO: socket.emit('join_room', { roomId }) — приєднатись до кімнати на сервері
    return () => {
      // TODO: socket.emit('leave_room', { roomId }) — вийти при розмонтуванні
    }
  }, [roomId])

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl">
        <p className="text-indigo-300/60 text-sm uppercase tracking-widest mb-2">Кімната</p>
        <h1 className="text-4xl font-black text-white font-mono tracking-widest mb-6">{roomId}</h1>

        <p className="text-white/50 text-sm mb-8">
          Очікування гравців…
          {/* TODO: відображати список гравців з room_state */}
        </p>

        <button
          onClick={() => navigate('/')}
          className="
            px-6 py-2.5 rounded-xl text-sm font-semibold
            bg-white/10 hover:bg-white/20 text-white/70 hover:text-white
            border border-white/10 hover:border-white/20
            transition-all duration-200
          "
        >
          ← Назад до меню
        </button>
      </div>
    </div>
  )
}
