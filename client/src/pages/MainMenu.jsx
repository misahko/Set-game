import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import socket          from '../socket'
import { getPlayerId }  from '../utils/playerId'
import { CLIENT_GAME_LIST, DEFAULT_GAME_ID } from '../games/registry'
import PlayerNameInput  from '../components/PlayerNameInput'
import CreateRoomSection from '../components/CreateRoomSection'
import JoinRoomSection   from '../components/JoinRoomSection'
import OpenRoomsList     from '../components/OpenRoomsList'

const NAME_KEY = 'set_player_name'

export default function MainMenu() {
  const navigate = useNavigate()

  const [playerName,     setPlayerName]     = useState(() => localStorage.getItem(NAME_KEY) ?? '')
  const [selectedGameId, setSelectedGameId] = useState(DEFAULT_GAME_ID)
  const [rooms,          setRooms]          = useState([])
  const [loading,        setLoading]        = useState(false)
  const [error,          setError]          = useState(null)

  const isReady = playerName.trim().length > 0

  function handleNameChange(name) {
    setPlayerName(name)
    localStorage.setItem(NAME_KEY, name)
  }

  useEffect(() => {
    function onRoomJoined({ room }) {
      setLoading(false)
      navigate(`/room/${room.id}`)
    }
    function onRoomsList(list) {
      setRooms(list)
    }
    function onError({ message }) {
      setLoading(false)
      setError(message)
    }

    socket.on('room_joined', onRoomJoined)
    socket.on('rooms_list',  onRoomsList)
    socket.on('error',       onError)

    // Request open rooms on mount and refresh every 5 seconds
    socket.emit('get_rooms')
    const interval = setInterval(() => socket.emit('get_rooms'), 5000)

    return () => {
      socket.off('room_joined', onRoomJoined)
      socket.off('rooms_list',  onRoomsList)
      socket.off('error',       onError)
      clearInterval(interval)
    }
  }, [navigate])

  function handleCreate() {
    setError(null)
    setLoading(true)
    socket.emit('create_room', {
      gameId: selectedGameId,
      playerName: playerName.trim(),
      playerId: getPlayerId(),
    })
  }

  function handleJoin(roomId) {
    setError(null)
    setLoading(true)
    socket.emit('join_room', { roomId, playerName: playerName.trim(), playerId: getPlayerId() })
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/20 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-violet-600/20 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md flex flex-col gap-8">
        {/* Title */}
        <div className="text-center">
          <div className="flex justify-center gap-2 mb-3 text-3xl" aria-hidden>
            {['🔴','🟣','🟢'].map((e, i) => (
              <span key={i} className="inline-block animate-bounce"
                style={{ animationDelay: `${i * 150}ms`, animationDuration: '2s' }}>
                {e}
              </span>
            ))}
          </div>
          <h1 className="text-5xl font-black text-white tracking-tight">SET</h1>
          <p className="mt-1 text-indigo-300/70 text-sm tracking-widest uppercase">
            Multiplayer Card Game
          </p>
        </div>

        {/* Error banner */}
        {error && (
          <div className="bg-red-500/20 border border-red-500/40 text-red-300 text-sm rounded-xl px-4 py-3 text-center">
            {error}
          </div>
        )}

        {/* Menu card */}
        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl shadow-black/40 flex flex-col gap-6">
          <PlayerNameInput value={playerName} onChange={handleNameChange} />

          <div className="border-t border-white/10" />

          <CreateRoomSection
            games={CLIENT_GAME_LIST}
            selectedGameId={selectedGameId}
            onSelectGame={setSelectedGameId}
            disabled={!isReady}
            loading={loading}
            onCreate={handleCreate}
          />

          <div className="flex items-center gap-3">
            <div className="flex-1 border-t border-white/10" />
            <span className="text-xs text-white/30 uppercase tracking-wider">або</span>
            <div className="flex-1 border-t border-white/10" />
          </div>

          <JoinRoomSection
            disabled={!isReady}
            loading={loading}
            onJoin={handleJoin}
          />

          <div className="border-t border-white/10" />

          <OpenRoomsList
            rooms={rooms}
            disabled={!isReady || loading}
            onJoin={handleJoin}
          />
        </div>

        <p className="text-center text-xs text-white/20">SET Card Game • Multiplayer Edition</p>
      </div>
    </div>
  )
}
