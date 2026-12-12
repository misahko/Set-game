import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import socket from "../socket";
import { getPlayerId } from "../utils/playerId";
import { HOW_TO_PLAY } from "../games/set/howToPlay";
import SetGameView from "../games/set/SetGameView";
import { useSetGame } from "../games/set/useSetGame";

const NAME_KEY = "set_player_name";

// ─── Small screen components ──────────────────────────────────────────────────

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center">
      <div className="text-center">
        <div className="flex justify-center gap-1.5 mb-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="w-2 h-2 rounded-full bg-indigo-400 animate-bounce"
              style={{ animationDelay: `${i * 150}ms` }}
            />
          ))}
        </div>
        <p className="text-white/50 text-sm">Підключення до кімнати…</p>
      </div>
    </div>
  );
}

function ErrorScreen({ message, onBack }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-sm text-center">
        <div className="text-5xl mb-6">😕</div>
        <h2 className="text-2xl font-bold text-white mb-2">Помилка</h2>
        <p className="text-white/60 mb-8">{message}</p>
        <button
          onClick={onBack}
          className="px-6 py-3 rounded-xl font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
        >
          ← Назад до меню
        </button>
      </div>
    </div>
  );
}

function GameOverScreen({ users, onBack }) {
  const rankedUsers = users.filter((u) => u.role !== "spectator");
  const medals = ["🥇", "🥈", "🥉"];
  const winner = rankedUsers[0];
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 32 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm"
      >
        <div className="text-center mb-8">
          <div className="text-6xl mb-3">🏆</div>
          <h1 className="text-4xl font-black text-white">Гру завершено!</h1>
          {winner && (
            <p className="text-indigo-300/80 mt-2">
              Перемагає{" "}
              <span className="text-white font-bold">{winner.name}</span>
            </p>
          )}
        </div>

        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 mb-6 flex flex-col gap-2">
          {rankedUsers.map((u, i) => (
            <div key={u.id} className="flex items-center gap-3 py-1.5">
              <span className="text-2xl w-8 text-center">
                {medals[i] ?? "  "}
              </span>
              <span className="flex-1 text-white font-medium">{u.name}</span>
              <span className="text-indigo-400 font-black text-lg">
                {u.score}
              </span>
            </div>
          ))}
        </div>

        <button
          onClick={onBack}
          className="w-full py-4 rounded-xl font-bold text-lg bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30 transition-colors"
        >
          На головну
        </button>
      </motion.div>
    </div>
  );
}

// ─── Lobby ────────────────────────────────────────────────────────────────────

const ROLE_STYLE = {
  admin: "bg-amber-500/20  text-amber-300  border-amber-500/30",
  player: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30",
  spectator: "bg-slate-500/20  text-slate-400  border-slate-500/30",
};
const ROLE_LABEL = { admin: "Адмін", player: "Гравець", spectator: "Глядач" };

function RoleBadge({ role }) {
  return (
    <span
      className={`text-xs px-2 py-0.5 rounded-full border font-medium ${ROLE_STYLE[role]}`}
    >
      {ROLE_LABEL[role]}
    </span>
  );
}

function LobbyView({ roomId, players, myRole, onStartGame, onLeave }) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <p className="text-indigo-300/60 text-sm uppercase tracking-widest mb-1">
            Кімната
          </p>
          <h1 className="text-4xl font-black text-white font-mono tracking-widest">
            {roomId}
          </h1>
          <p className="text-white/30 text-xs mt-1">
            Поділись цим кодом з друзями
          </p>
        </div>

        <div className="bg-white/5 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-2xl flex flex-col gap-5">
          {/* Players */}
          <div>
            <h2 className="text-white/50 text-xs uppercase tracking-widest mb-3 font-medium">
              Гравці ({players.length})
            </h2>
            <ul className="flex flex-col gap-2">
              {players.map((p) => (
                <li
                  key={p.id}
                  className={`flex items-center gap-3 py-2.5 px-3 rounded-xl bg-white/5 border border-white/10 transition-opacity ${p.online === false ? "opacity-40" : ""}`}
                >
                  <span className="flex-1 text-white font-medium truncate">
                    {p.name}
                  </span>
                  {p.online === false ? (
                    <span className="text-xs text-white/40">відключений</span>
                  ) : (
                    <RoleBadge role={p.role} />
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-white/10" />

          {/* How to play */}
          <div>
            <h2 className="text-white/50 text-xs uppercase tracking-widest mb-3 font-medium">
              Як грати
            </h2>
            <div className="flex flex-col gap-3">
              {HOW_TO_PLAY.map(({ icon, title, text }) => (
                <div key={title} className="flex gap-3">
                  <span className="text-lg leading-tight shrink-0 mt-0.5">
                    {icon}
                  </span>
                  <div>
                    <p className="text-white/70 text-sm font-semibold leading-tight">
                      {title}
                    </p>
                    <p className="text-white/40 text-xs mt-0.5 leading-relaxed">
                      {text}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-white/10" />

          {/* Action */}
          {myRole === "admin" ? (
            <div className="flex flex-col gap-2">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onStartGame}
                disabled={
                  players.filter((p) => p.role !== "spectator").length < 2
                }
                className="w-full py-4 rounded-xl text-lg font-black bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30 transition-colors disabled:opacity-50"
              >
                Почати гру
              </motion.button>
              {players.filter((p) => p.role !== "spectator").length < 2 && (
                <p className="text-center text-xs text-white/30">
                  Потрібно мінімум 2 гравці
                </p>
              )}
            </div>
          ) : (
            <div className="text-center py-2">
              <p className="text-white/40 text-sm">
                {myRole === "spectator"
                  ? "Ви спостерігаєте за грою"
                  : "Очікуємо адміністратора…"}
              </p>
              <div className="flex justify-center gap-1.5 mt-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}

          <button
            onClick={onLeave}
            className="text-xs text-white/30 hover:text-white/60 transition-colors text-center"
          >
            ← Вийти з кімнати
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Root component ───────────────────────────────────────────────────────────

export default function GameRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();

  const [status, setStatus] = useState("loading"); // loading|waiting|playing|finished|error
  const [myRole, setMyRole] = useState(null);
  const [players, setPlayers] = useState([]);
  const [finalUsers, setFinalUsers] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);

  // Register SET socket listeners before emitting join_room below
  const {
    boardCards,
    deckSize,
    selectedCards,
    setResult,
    lastSetBy,
    roundNotif,
    isBlocked,
    displayTimeLeft,
    handleSetRoomJoined,
    handleSetGameStarted,
    handleCardClick,
    handleSetSubmit,
    handleClearSelection,
  } = useSetGame({ socket, myRole, setPlayers });

  // True only after server confirms room_joined. Cleanup skips leave_room until
  // then, which prevents React StrictMode's test-unmount from evicting the user
  // before the async join response arrives.
  const hasJoinedRef = useRef(false);
  const playerName = localStorage.getItem(NAME_KEY) ?? "";

  useEffect(() => {
    if (!playerName) {
      navigate("/", { replace: true });
      return;
    }

    function onRoomJoined({ role, room }) {
      hasJoinedRef.current = true;
      setMyRole(role);
      setStatus(room.status);
      setPlayers(room.users);
      handleSetRoomJoined(room, socket.id);
    }
    function onRoomUpdated({ users }) {
      setPlayers(users);
      const self = users.find((u) => u.id === socket.id);
      if (self) setMyRole(self.role);
    }
    function onGameStarted({ room }) {
      const self = room.users.find((u) => u.id === socket.id);
      if (self) setMyRole(self.role);
      setStatus(room.status);
      setPlayers(room.users);
      handleSetGameStarted(room);
    }
    function onGameOver({ users }) {
      setFinalUsers(users);
      setStatus("finished");
    }
    function onError({ message }) {
      setErrorMsg(message);
      setStatus("error");
    }

    socket.on("room_joined", onRoomJoined);
    socket.on("room_updated", onRoomUpdated);
    socket.on("game_started", onGameStarted);
    socket.on("game_over", onGameOver);
    socket.on("error", onError);

    socket.emit("join_room", { roomId, playerName, playerId: getPlayerId() });

    return () => {
      socket.off("room_joined", onRoomJoined);
      socket.off("room_updated", onRoomUpdated);
      socket.off("game_started", onGameStarted);
      socket.off("game_over", onGameOver);
      socket.off("error", onError);
      if (hasJoinedRef.current) {
        hasJoinedRef.current = false;
        socket.emit("leave_room");
      }
    };
  }, [roomId, playerName, navigate, handleSetRoomJoined, handleSetGameStarted]);

  const handleStartGame = useCallback(() => {
    socket.emit("start_game");
  }, []);

  const handleLeave = useCallback(() => {
    hasJoinedRef.current = false;
    socket.emit("leave_room");
    navigate("/");
  }, [navigate]);

  // ─── Render ────────────────────────────────────────────────────────────────

  if (status === "loading") return <LoadingScreen />;
  if (status === "error")
    return <ErrorScreen message={errorMsg} onBack={() => navigate("/")} />;
  if (status === "finished")
    return <GameOverScreen users={finalUsers} onBack={() => navigate("/")} />;

  if (status === "waiting") {
    return (
      <LobbyView
        roomId={roomId}
        players={players}
        myRole={myRole}
        onStartGame={handleStartGame}
        onLeave={handleLeave}
      />
    );
  }

  return (
    <SetGameView
      roomId={roomId}
      players={players}
      boardCards={boardCards}
      deckSize={deckSize}
      actualTimeLeft={displayTimeLeft}
      selectedCards={selectedCards}
      setResult={setResult}
      lastSetBy={lastSetBy}
      roundNotif={roundNotif}
      myRole={myRole}
      isBlocked={isBlocked}
      onCardClick={handleCardClick}
      onSetSubmit={handleSetSubmit}
      onLeave={handleLeave}
      onClearSelection={handleClearSelection}
    />
  );
}
