import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export default function JoinRoomSection({ disabled }) {
  const [roomCode, setRoomCode] = useState('')
  const navigate = useNavigate()

  function handleJoin() {
    const id = roomCode.trim().toUpperCase()
    if (!id) return
    // TODO: socket.emit('join_room', { roomId: id, playerName }) — підключитись до існуючої кімнати
    navigate(`/room/${id}`)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') handleJoin()
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">Приєднатись за кодом</h2>
      <div className="flex gap-2">
        <input
          type="text"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          onKeyDown={handleKeyDown}
          placeholder="Код кімнати (напр. A7B9K)"
          maxLength={5}
          disabled={disabled}
          className="
            flex-1 px-4 py-3 rounded-xl
            bg-white/10 border border-white/20
            text-white placeholder-white/40 font-mono tracking-widest
            focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-transparent
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-all duration-200
          "
        />
        <button
          onClick={handleJoin}
          disabled={disabled || !roomCode.trim()}
          className="
            px-5 py-3 rounded-xl font-semibold
            bg-violet-600 hover:bg-violet-500 text-white
            shadow-md shadow-violet-600/30
            disabled:opacity-40 disabled:cursor-not-allowed
            active:scale-[0.97] transition-all duration-200
          "
        >
          Увійти
        </button>
      </div>
    </div>
  )
}
