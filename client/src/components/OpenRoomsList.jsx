function RoomRow({ room, disabled, onJoin }) {
  const isFull = room.playerCount >= room.maxPlayers

  return (
    <div className="
      flex items-center justify-between
      px-4 py-3 rounded-xl
      bg-white/5 border border-white/10
      hover:bg-white/10 hover:border-white/20
      transition-all duration-200
    ">
      <div className="flex flex-col">
        <span className="text-white font-medium">
          {room.adminName ? `Кімната ${room.adminName}` : 'Кімната'}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-sm text-indigo-300/70 font-mono tracking-widest">#{room.id}</span>
          {room.gameName && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-white/10 text-indigo-200/80 font-medium">
              {room.gameName}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <div className={`w-2 h-2 rounded-full ${isFull ? 'bg-red-400' : 'bg-emerald-400'}`} />
          <span className="text-sm text-white/70">{room.playerCount}/{room.maxPlayers}</span>
        </div>
        <button
          onClick={() => onJoin(room.id)}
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

export default function OpenRoomsList({ rooms, disabled, onJoin }) {
  if (rooms.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold text-white/90">Відкриті кімнати</h2>
        <p className="text-sm text-white/30 text-center py-3">Немає активних кімнат</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">
        Відкриті кімнати
        <span className="ml-2 text-xs text-indigo-300/50 font-normal">({rooms.length})</span>
      </h2>
      <div className="flex flex-col gap-2">
        {rooms.map(room => (
          <RoomRow key={room.id} room={room} disabled={disabled} onJoin={onJoin} />
        ))}
      </div>
    </div>
  )
}
