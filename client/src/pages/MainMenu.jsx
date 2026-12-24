import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, Navigate } from "react-router-dom";
import socket from "../socket";
import { getPlayerId } from "../utils/playerId";
import {
  NAME_KEY,
  LAST_GAME_KEY,
  readStorage,
  writeStorage,
} from "../utils/storage";
import { CLIENT_GAME_LIST } from "../games/registry";
import { HowToPlay } from "../components/game";
import GamesSidebar from "../components/GamesSidebar";
import PlayerNameInput from "../components/PlayerNameInput";
import CreateRoomSection from "../components/CreateRoomSection";
import JoinRoomSection from "../components/JoinRoomSection";
import OpenRoomsList from "../components/OpenRoomsList";

export default function MainMenu({ games = CLIENT_GAME_LIST }) {
  const { gameId } = useParams();
  const navigate = useNavigate();

  const currentGame = games.find((g) => g.id === gameId) ?? null;

  const [playerName, setPlayerName] = useState(() => readStorage(NAME_KEY, ""));
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const isReady = playerName.trim().length > 0;

  useEffect(() => {
    if (currentGame) {
      writeStorage(LAST_GAME_KEY, currentGame.id);
    }
  }, [currentGame]);

  useEffect(() => {
    function onRoomJoined({ room }) {
      setLoading(false);
      navigate(`/room/${room.id}`);
    }
    function onRoomsList(list) {
      setRooms(Array.isArray(list) ? list : []);
    }
    function onError({ message }) {
      setLoading(false);
      setError(message);
    }

    socket.on("room_joined", onRoomJoined);
    socket.on("rooms_list", onRoomsList);
    socket.on("error", onError);

    socket.emit("get_rooms");
    const interval = setInterval(() => socket.emit("get_rooms"), 5000);

    return () => {
      socket.off("room_joined", onRoomJoined);
      socket.off("rooms_list", onRoomsList);
      socket.off("error", onError);
      clearInterval(interval);
    };
  }, [navigate]);

  const roomCounts = useMemo(() => {
    const counts = {};
    for (const room of rooms) {
      if (room?.gameId) {
        counts[room.gameId] = (counts[room.gameId] ?? 0) + 1;
      }
    }
    return counts;
  }, [rooms]);

  const currentGameRooms = useMemo(() => {
    if (!currentGame) return [];
    return rooms.filter((r) => r.gameId === currentGame.id);
  }, [rooms, currentGame]);

  if (!currentGame) {
    return <Navigate to={`/games/${games[0].id}`} replace />;
  }

  function handleNameChange(name) {
    setPlayerName(name);
    writeStorage(NAME_KEY, name);
  }

  function handleCreate() {
    setError(null);
    setLoading(true);
    socket.emit("create_room", {
      gameId: currentGame.id,
      playerName: playerName.trim(),
      playerId: getPlayerId(),
    });
  }

  function handleJoin(roomId) {
    setError(null);
    setLoading(true);
    socket.emit("join_room", {
      roomId,
      playerName: playerName.trim(),
      playerId: getPlayerId(),
    });
  }

  return (
    <div className="min-h-[100dvh] bg-app-gradient text-white flex flex-col min-[700px]:flex-row relative">
      {/* Subtle decorative glow */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-brand-strong/15 rounded-pill blur-3xl" />
        <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-brand-accent/15 rounded-pill blur-3xl" />
      </div>

      <GamesSidebar
        games={games}
        currentGame={currentGame}
        roomCounts={roomCounts}
        playerName={playerName}
        onNameChange={handleNameChange}
      />

      <main className="relative flex-1 min-w-0 px-4 py-5 sm:px-8 sm:py-8 pb-28 min-[700px]:pb-8">
        <div className="max-w-2xl mx-auto flex flex-col gap-5">
          {/* Player name visible & editable on tablet rail & phone before opening drawer */}
          <div className="lg:hidden bg-surface-glass backdrop-blur-md border border-edge rounded-panel p-4">
            <PlayerNameInput
              id="page-player-name"
              value={playerName}
              onChange={handleNameChange}
              compact
            />
          </div>

          {error && (
            <div className="bg-danger/20 border border-danger/40 text-red-200 text-sm rounded-control px-4 py-3 text-center">
              {error}
            </div>
          )}

          <CreateRoomSection
            game={currentGame}
            disabled={!isReady}
            loading={loading}
            onCreate={handleCreate}
          />

          {currentGame.howToPlay?.length > 0 && (
            <div className="bg-surface-glass backdrop-blur-md border border-edge rounded-panel p-5 sm:p-panel">
              <HowToPlay items={currentGame.howToPlay} />
            </div>
          )}

          <div className="bg-surface-glass backdrop-blur-md border border-edge rounded-panel p-5 sm:p-panel flex flex-col gap-6">
            <JoinRoomSection
              disabled={!isReady}
              loading={loading}
              onJoin={handleJoin}
            />

            <div className="border-t border-edge" />

            <OpenRoomsList
              rooms={currentGameRooms}
              disabled={!isReady || loading}
              onJoin={handleJoin}
            />
          </div>
        </div>
      </main>

      {/* Pinned bottom Create Room bar on phones (< 700px) */}
      <div
        data-testid="mobile-create-bar"
        className="min-[700px]:hidden fixed bottom-0 inset-x-0 z-20 bg-bar-solid backdrop-blur-md border-t border-edge px-4 pt-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <button
          type="button"
          onClick={handleCreate}
          disabled={!isReady || loading}
          data-testid="mobile-create-room-btn"
          className="min-h-[48px] w-full py-3 px-6 rounded-control font-bold text-base tracking-wide bg-gradient-to-r from-brand to-brand-accent text-white shadow-lg shadow-brand/30 disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98] transition-all cursor-pointer"
        >
          {loading ? "Створення…" : "Створити кімнату"}
        </button>
      </div>
    </div>
  );
}
