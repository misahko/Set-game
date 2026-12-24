import { useState } from "react";

export default function JoinRoomSection({ disabled, loading, onJoin }) {
  const [roomCode, setRoomCode] = useState("");

  function handleJoin() {
    const id = roomCode.trim().toUpperCase();
    if (id.length === 5) onJoin(id);
  }

  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-base font-semibold text-white/90">
        Вхід за кодом
      </h2>
      <div className="flex flex-col min-[420px]:flex-row gap-2">
        <input
          type="text"
          value={roomCode}
          onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === "Enter" && handleJoin()}
          placeholder="Код кімнати (5 символів)"
          maxLength={5}
          disabled={disabled || loading}
          data-testid="join-code-input"
          className="flex-1 min-h-[44px] px-4 py-2.5 rounded-control bg-surface-elevated border border-edge-strong text-white placeholder-white/40 font-mono tracking-widest focus:outline-none focus:ring-2 focus:ring-violet-400 focus:border-transparent disabled:opacity-40 disabled:cursor-not-allowed transition-all duration-200"
        />
        <button
          type="button"
          onClick={handleJoin}
          disabled={disabled || loading || roomCode.trim().length !== 5}
          data-testid="join-code-submit"
          className="min-h-[44px] px-5 py-2.5 rounded-control font-semibold bg-brand-accent hover:bg-violet-500 text-white shadow-md shadow-brand-accent/30 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.97] transition-all duration-200 shrink-0 cursor-pointer"
        >
          {loading ? "…" : "Увійти"}
        </button>
      </div>
      <p className="text-xs text-white/35">
        Можна ввести код кімнати будь-якої гри — перенаправимо автоматично.
      </p>
    </div>
  );
}
