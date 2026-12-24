function RoomRow({ room, disabled, onJoin }) {
  const isFull = room.playerCount >= room.maxPlayers;

  return (
    <div className="min-h-[56px] flex items-center justify-between gap-3 px-4 py-2.5 rounded-control bg-surface-glass border border-edge hover:bg-surface-elevated hover:border-edge-strong transition-all duration-200">
      <div className="flex flex-col min-w-0">
        <span className="text-white font-medium truncate">
          {room.adminName ? `Кімната ${room.adminName}` : "Кімната"}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-brand-muted/75 font-mono tracking-widest">
            #{room.id}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5">
          <div
            className={`w-2 h-2 rounded-pill ${
              isFull ? "bg-danger" : "bg-emerald-400"
            }`}
          />
          <span className="text-sm text-white/70 tabular-nums">
            {room.playerCount}/{room.maxPlayers}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onJoin(room.id)}
          disabled={disabled || isFull}
          className="min-h-[44px] px-4 py-2 rounded-chip text-sm font-semibold bg-brand-strong/80 hover:bg-brand text-white disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.96] transition-all duration-200 cursor-pointer"
        >
          {isFull ? "Заповнено" : "Увійти"}
        </button>
      </div>
    </div>
  );
}

export default function OpenRoomsList({ rooms, disabled, onJoin }) {
  if (rooms.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-base font-semibold text-white/90">
          Відкриті кімнати
        </h2>
        <div
          data-testid="open-rooms-empty"
          className="rounded-control border border-dashed border-edge bg-surface-glass px-4 py-6 text-center"
        >
          <p className="text-sm text-white/45">
            Для цієї гри ще немає відкритих кімнат
          </p>
          <p className="text-xs text-white/30 mt-1">
            Створи нову кімнату або зайди за кодом від друзів
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-white/90">
        Відкриті кімнати
        <span className="ml-2 text-xs text-brand-muted/60 font-normal">
          ({rooms.length})
        </span>
      </h2>
      <div className="flex flex-col gap-2" data-testid="open-rooms-list">
        {rooms.map((room) => (
          <RoomRow
            key={room.id}
            room={room}
            disabled={disabled}
            onJoin={onJoin}
          />
        ))}
      </div>
    </div>
  );
}
