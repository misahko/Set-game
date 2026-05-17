import { useNavigate } from 'react-router-dom'

// TODO: замінити на дані з socket.on('rooms_list', ...) — список кімнат у реальному часі
const MOCK_ROOMS = [
  { id: 'VL4D1', host: 'Влад', current: 2, max: 4 },
  { id: 'ANN4K', host: 'Анна', current: 1, max: 4 },
  { id: 'MAX77', host: 'Максим', current: 3, max: 4 },
]

function RoomRow({ room, disabled }) {
  const navigate = useNavigate()
  const isFull = room.current >= room.max

  function handleEnter() {
    if (isFull) return
    // TODO: socket.emit('join_room', { roomId: room.id, playerName })
    navigate(`/room/${room.id}`)
  }

  return (
    <div className="
      flex items-center justify-between
      px-4 py-3 rounded-xl
      bg-white/5 border border-white/10
      hover:bg-white/10 hover:border-white/20
      transition-all duration-200
    ">
      <div className="flex flex-col">
        <span className="text-white font-medium">Кімната {room.host}</span>
        <span className="text-sm text-indigo-300/70 font-mono">#{room.id}</span>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <div className={`w-2 h-2 rounded-full ${isFull ? 'bg-red-400' : 'bg-emerald-400'}`} />
          <span className="text-sm text-white/70">
            {room.current}/{room.max}
          </span>
        </div>
        <button
          onClick={handleEnter}
          disabled={disabled || isFull}
          className="
            px-4 py-1.5 rounded-lg text-sm font-semibold
            bg-indigo-600/60 hover:bg-indigo-500 text-white
            disabled:opacity-40 disabled:cursor-not-allowed
            active:scale-[0.96] transition-all duration-200
          "
        >
          {isFull ? 'Заповнено' : 'Увійти'}
        </button>
      </div>
    </div>
  )
}

export default function OpenRoomsList({ disabled }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-white/90">Відкриті кімнати</h2>
        {/* TODO: показувати лічильник онлайн гравців через socket */}
        <span className="text-xs text-indigo-300/60">Мок-дані</span>
      </div>
      <div className="flex flex-col gap-2">
        {MOCK_ROOMS.map((room) => (
          <RoomRow key={room.id} room={room} disabled={disabled} />
        ))}
      </div>
    </div>
  )
}
