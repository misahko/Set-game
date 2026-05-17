import { useNavigate } from 'react-router-dom'

function generateRoomId() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 5 }, () => chars[Math.floor(Math.random() * chars.length)]).join('')
}

export default function CreateRoomSection({ disabled }) {
  const navigate = useNavigate()

  function handleCreate() {
    const roomId = generateRoomId()
    // TODO: socket.emit('create_room', { roomId, playerName }) — повідомити сервер про створення кімнати
    navigate(`/room/${roomId}`)
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">Нова гра</h2>
      <button
        onClick={handleCreate}
        disabled={disabled}
        className="
          w-full py-4 px-6 rounded-xl font-bold text-lg tracking-wide
          bg-gradient-to-r from-indigo-500 to-violet-500
          text-white shadow-lg shadow-indigo-500/30
          hover:from-indigo-400 hover:to-violet-400 hover:shadow-indigo-400/40 hover:-translate-y-0.5
          disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0
          active:scale-[0.98] transition-all duration-200
        "
      >
        Створити кімнату
      </button>
    </div>
  )
}
