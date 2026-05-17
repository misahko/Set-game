import { useState } from 'react'
import PlayerNameInput from '../components/PlayerNameInput'
import CreateRoomSection from '../components/CreateRoomSection'
import JoinRoomSection from '../components/JoinRoomSection'
import OpenRoomsList from '../components/OpenRoomsList'

// Картки SET — декоративний фон
const SET_CARDS_PREVIEW = ['🔴', '🟣', '🟢']

export default function MainMenu() {
  const [playerName, setPlayerName] = useState('')
  const isReady = playerName.trim().length > 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      {/* Декоративне світло позаду */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md flex flex-col gap-8">
        {/* Заголовок */}
        <div className="text-center">
          <div className="flex justify-center gap-2 mb-3 text-3xl" aria-hidden>
            {SET_CARDS_PREVIEW.map((emoji, i) => (
              <span
                key={i}
                className="inline-block animate-bounce"
                style={{ animationDelay: `${i * 150}ms`, animationDuration: '2s' }}
              >
                {emoji}
              </span>
            ))}
          </div>
          <h1 className="text-5xl font-black text-white tracking-tight">SET</h1>
          <p className="mt-1 text-indigo-300/70 text-sm tracking-widest uppercase">
            Multiplayer Card Game
          </p>
        </div>

        {/* Картка меню */}
        <div className="
          bg-white/5 backdrop-blur-md
          border border-white/10
          rounded-2xl p-6
          shadow-2xl shadow-black/40
          flex flex-col gap-6
        ">
          <PlayerNameInput value={playerName} onChange={setPlayerName} />

          {/* Розділювач */}
          <div className="border-t border-white/10" />

          <CreateRoomSection disabled={!isReady} />

          {/* Розділювач з текстом */}
          <div className="flex items-center gap-3">
            <div className="flex-1 border-t border-white/10" />
            <span className="text-xs text-white/30 uppercase tracking-wider">або</span>
            <div className="flex-1 border-t border-white/10" />
          </div>

          <JoinRoomSection disabled={!isReady} />

          {/* Розділювач */}
          <div className="border-t border-white/10" />

          <OpenRoomsList disabled={!isReady} />
        </div>

        <p className="text-center text-xs text-white/20">
          SET Card Game • Multiplayer Edition
        </p>
      </div>
    </div>
  )
}
