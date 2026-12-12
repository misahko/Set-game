import { useState } from "react";

export default function JoinRoomSection({ disabled, loading, onJoin }) {
  const [roomCode, setRoomCode] = useState("");

  function handleJoin() {
    const id = roomCode.trim().toUpperCase();
    if (id.length === 5) onJoin(id);
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold text-white/90">
        Приєднатись за кодом
      </h2>
      <div className="grid grid-cols-3 lg:grid-cols-4 gap-2">
        <input
          type="text"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === "Enter" && handleJoin()}
          placeholder="Код кімнати (5 символів)"
          maxLength={5}
          disabled={disabled || loading}
          className="
            col-span-2 lg:col-span-3 px-4 py-3 rounded-xl
            bg-white/10 border border-white/20
            text-white placeholder-white/40 font-mono tracking-widest
            focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-transparent
            disabled:opacity-40 disabled:cursor-not-allowed
            transition-all duration-200
          "
        />
        <button
          onClick={handleJoin}
          disabled={disabled || loading || roomCode.trim().length !== 5}
          className="
            justify-end px-5 py-3 rounded-xl font-semibold
            bg-violet-600 hover:bg-violet-500 text-white
            shadow-md shadow-violet-600/30
            disabled:opacity-40 disabled:cursor-not-allowed
            active:scale-[0.97] transition-all duration-200
          "
        >
          {loading ? "…" : "Увійти"}
        </button>
      </div>
    </div>
  );
}
