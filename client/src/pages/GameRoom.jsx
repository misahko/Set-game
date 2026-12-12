import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import socket from "../socket";
import Card from "../components/Card";
import { getPlayerId } from "../utils/playerId";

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
  const medals = ["🥇", "🥈", "🥉"];
  const winner = users[0];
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
          {users.map((u, i) => (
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

const HOW_TO_PLAY = [
  {
    icon: "🃏",
    title: "Мета",
    text: "Знайди 3 картки, де кожна властивостивість або однакова у всіх, або різна у всіх.",
  },
  {
    icon: "🔷",
    title: "Властивості",
    text: "Форма · Колір · Заповнення · Кількість",
  },
  {
    icon: "✅",
    title: "Приклад",
    text: "1 червоний овал (суцільний) · 2 зелені ромби (смугасті) · 3 фіолетові squiggle (пусті)",
  },
];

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

// ─── Game: score panel ────────────────────────────────────────────────────────

function formatTimeLeft(ms) {
  const secs = Math.ceil(ms / 1000);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function ScorePanel({ players, deckSize, onLeave }) {
  return (
    <header className="bg-slate-900/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-10">
      <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
        <div className="flex-1 flex items-center gap-4 overflow-x-auto">
          {players.map(
            (p) =>
              p.role !== "spectator" && (
                <div
                  key={p.id}
                  className={`flex items-center gap-1.5 shrink-0 transition-opacity ${p.online === false ? "opacity-40" : ""}`}
                >
                  <span className="text-white/80 text-sm font-medium whitespace-nowrap">
                    {p.name}
                  </span>
                  <span className="text-indigo-400 font-black text-sm">
                    {p.score}
                  </span>
                  {p.online === false && (
                    <span className="text-white/30 text-xs">↻</span>
                  )}
                </div>
              ),
          )}
        </div>

        <div className="shrink-0 flex items-center gap-3">
          {deckSize > 0 && (
            <span className="text-white/40 text-sm hidden sm:block">
              Колода: {deckSize}
            </span>
          )}
          <button
            onClick={onLeave}
            className="px-3 py-1.5 text-xs font-semibold text-white/50 hover:text-white border border-white/10 hover:border-white/30 rounded-lg transition-all"
          >
            Вийти
          </button>
        </div>
      </div>
    </header>
  );
}

// ─── Game: board ──────────────────────────────────────────────────────────────

function GameView({
  roomId,
  players,
  boardCards,
  deckSize,
  actualTimeLeft,
  selectedCards,
  setResult,
  lastSetBy,
  roundNotif,
  myRole,
  isBlocked,
  onCardClick,
  onSetSubmit,
  onLeave,
  onClearSelection,
}) {
  const isInteractive = myRole !== "spectator" && !isBlocked && !setResult;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900">
      <ScorePanel players={players} deckSize={deckSize} onLeave={onLeave} />

      <main
        className="max-w-5xl mx-auto px-4 py-6 pb-28 relative"
        onContextMenu={(e) => {
          e.preventDefault();
          onClearSelection();
        }}
      >
        {myRole === "spectator" && (
          <p className="mb-4 text-center text-xs text-white/30 uppercase tracking-widest">
            Режим перегляду
          </p>
        )}

        {/* Result popup */}
        <AnimatePresence>
          {setResult === "correct" && (
            <motion.div
              key="ok"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-green-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-green-500/40 whitespace-nowrap"
            >
              {lastSetBy ? `${lastSetBy.playerName} знайшов(ла) Сет!` : "SET!"}{" "}
              🎉
            </motion.div>
          )}
          {setResult === "incorrect" && (
            <motion.div
              key="no"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-red-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-red-500/40"
            >
              Не Сет ❌
            </motion.div>
          )}
          {roundNotif === "skipped" && (
            <motion.div
              key="skipped"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-amber-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-amber-500/40 whitespace-nowrap"
            >
              Ніхто не вгадав — новий раунд 🔄
            </motion.div>
          )}
          {roundNotif === "cards_added" && (
            <motion.div
              key="cards_added"
              initial={{ opacity: 0, y: 16, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
              className="absolute -top-1 left-1/2 -translate-x-1/2 z-20 pointer-events-none
                         bg-sky-500 text-white font-black text-base px-6 py-2 rounded-full
                         shadow-xl shadow-sky-500/40 whitespace-nowrap"
            >
              додано 3 карти ⏱️
            </motion.div>
          )}
        </AnimatePresence>

        {/* Card grid */}
        <motion.div
          layout
          className="grid grid-cols-3 sm:grid-cols-4 gap-3"
          style={{ perspective: "1200px" }}
        >
          {/* popLayout removes exiting cards from the grid flow immediately,
              keeping the row count stable while exit animations play. */}
          <AnimatePresence mode="popLayout">
            {boardCards.map((card, i) => {
              const isSelected = selectedCards.includes(card.id);
              const isCorrect = isSelected && setResult === "correct";
              const isIncorrect = isSelected && setResult === "incorrect";

              return (
                <motion.div
                  key={card.id}
                  layout
                  initial={{ opacity: 0, rotateX: -80, scale: 0.82, y: 16 }}
                  animate={{
                    opacity: 1,
                    rotateX: 0,
                    y: 0,
                    scale: isCorrect ? 1.1 : isSelected ? 1.06 : 1,
                    filter: isCorrect
                      ? "drop-shadow(0 0 12px rgb(74 222 128 / 0.9))"
                      : "drop-shadow(0 0 0px transparent)",
                    x: isIncorrect ? [0, -9, 9, -6, 6, -3, 3, 0] : 0,
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.6,
                    y: -18,
                    transition: { duration: 0.22 },
                  }}
                  transition={{
                    rotateX: {
                      type: "spring",
                      stiffness: 310,
                      damping: 24,
                      delay: i * 0.04,
                    },
                    y: {
                      type: "spring",
                      stiffness: 310,
                      damping: 24,
                      delay: i * 0.04,
                    },
                    opacity: { duration: 0.25, delay: i * 0.04 },
                    scale: { type: "spring", stiffness: 320, damping: 22 },
                    filter: { duration: 0.2 },
                    x: { duration: 0.38 },
                  }}
                >
                  <Card
                    {...card}
                    isSelected={isSelected}
                    isClickable={isInteractive}
                    onClick={() => onCardClick(card.id)}
                  />
                </motion.div>
              );
            })}
          </AnimatePresence>
        </motion.div>
      </main>

      {/* Fixed action bar */}
      {(() => {
        const urgent = actualTimeLeft !== null && actualTimeLeft < 30_000;
        const timerStr =
          actualTimeLeft !== null ? formatTimeLeft(actualTimeLeft) : null;
        return (
          <div className="fixed bottom-0 left-0 right-0 z-10 bg-slate-900/90 backdrop-blur-md border-t border-white/10">
            <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-4">
              {/* Left: room id + timer */}
              <div className="flex items-center gap-4 flex-1">
                <span className="text-white/30 font-mono text-base hidden sm:block">
                  {roomId}
                </span>
                {timerStr && (
                  <span
                    className={`font-mono text-xl font-bold tabular-nums transition-colors ${urgent ? "text-orange-400" : "text-white/60"}`}
                  >
                    ⏱ {timerStr}
                  </span>
                )}
              </div>

              {myRole !== "spectator" && (
                <>
                  <p className="text-white/40 text-sm shrink-0 hidden sm:block">
                    {isBlocked
                      ? "Чекай на наступний раунд"
                      : setResult === "correct"
                        ? null
                        : selectedCards.length === 3
                          ? "ПКМ — скинути вибір"
                          : selectedCards.length > 0
                            ? `Вибрано: ${selectedCards.length} / 3`
                            : "Вибери 3 картки"}
                  </p>
                  <motion.button
                    whileHover={
                      !isBlocked && selectedCards.length === 3 && !setResult
                        ? { scale: 1.05 }
                        : {}
                    }
                    whileTap={
                      !isBlocked && selectedCards.length === 3 && !setResult
                        ? { scale: 0.95 }
                        : {}
                    }
                    onClick={!isBlocked ? onSetSubmit : undefined}
                    disabled={
                      isBlocked || selectedCards.length !== 3 || !!setResult
                    }
                    className={[
                      "shrink-0 px-4 sm:px-8 py-2.5 rounded-xl font-black text-lg transition-all",
                      isBlocked
                        ? "bg-red-500/15 border border-red-500/30 text-red-400/70 cursor-not-allowed"
                        : "bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white shadow-lg shadow-indigo-500/30 disabled:opacity-25 disabled:cursor-not-allowed",
                    ].join(" ")}
                  >
                    {isBlocked ? "🚫 Заблоковано" : "SET!"}
                  </motion.button>
                </>
              )}
            </div>
          </div>
        );
      })()}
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
  const [boardCards, setBoardCards] = useState([]);
  const [deckSize, setDeckSize] = useState(0);
  const [selectedCards, setSelectedCards] = useState([]);
  const [setResult, setSetResult] = useState(null); // null|'correct'|'incorrect'
  const [lastSetBy, setLastSetBy] = useState(null);
  const [finalUsers, setFinalUsers] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const [isBlocked, setIsBlocked] = useState(false);
  const [roundNotif, setRoundNotif] = useState(null); // null|'skipped'
  const [roundTimerEndsAt, setRoundTimerEndsAt] = useState(null);
  const [actualTimeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    // Якщо таймера немає — просто виходимо. БЕЗ setTimeLeft(null)!
    if (!roundTimerEndsAt) return;

    const tick = () => setTimeLeft(Math.max(0, roundTimerEndsAt - Date.now()));

    tick();
    const id = setInterval(tick, 500);

    return () => clearInterval(id);
  }, [roundTimerEndsAt]);

  const checkingRef = useRef(false);
  const blockTimerRef = useRef(null);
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

    function applyRoom(room) {
      setStatus(room.status);
      setPlayers(room.users);
      setBoardCards(room.board ?? []);
      setDeckSize(room.deckSize ?? 0);
      if (room.roundTimerEndsAt) setRoundTimerEndsAt(room.roundTimerEndsAt);
    }

    function onRoomJoined({ role, room }) {
      hasJoinedRef.current = true;
      setMyRole(role);
      setIsBlocked((room.blockedPlayerIds ?? []).includes(socket.id));
      applyRoom(room);
    }
    function onRoomUpdated({ users }) {
      setPlayers(users);
      const self = users.find((u) => u.id === socket.id);
      if (self) setMyRole(self.role);
    }
    function onGameStarted({ room }) {
      const self = room.users.find((u) => u.id === socket.id);
      if (self) setMyRole(self.role);
      setIsBlocked(false);
      applyRoom(room);
    }
    function onBoardUpdated({
      board,
      users,
      deckSize: ds,
      lastSet,
      roundTimerEndsAt: rte,
    }) {
      clearTimeout(blockTimerRef.current);
      setBoardCards(board);
      setPlayers(users);
      setDeckSize(ds);
      setLastSetBy(lastSet ?? null);
      setSetResult("correct");
      setIsBlocked(false);
      setRoundNotif(null);
      if (rte) setRoundTimerEndsAt(rte);
      checkingRef.current = false;
      setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
        setLastSetBy(null);
      }, 900);
    }
    function onSetInvalid() {
      // Only fires for 'taken' (card grabbed by another player simultaneously)
      setSetResult("incorrect");
      checkingRef.current = false;
      setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
      }, 700);
    }
    function onSetBlocked() {
      checkingRef.current = false;
      setSetResult("incorrect");
      blockTimerRef.current = setTimeout(() => {
        setSelectedCards([]);
        setSetResult(null);
        setIsBlocked(true);
      }, 700);
    }
    function onCardsAdded({ board, deckSize: ds, roundTimerEndsAt: rte }) {
      clearTimeout(blockTimerRef.current);
      setIsBlocked(false);
      setBoardCards(board);
      setDeckSize(ds);
      setSelectedCards([]);
      setSetResult(null);
      setRoundNotif("cards_added");
      if (rte) setRoundTimerEndsAt(rte);
      setTimeout(() => setRoundNotif(null), 2500);
    }
    function onRoundSkipped({ room }) {
      clearTimeout(blockTimerRef.current);
      setIsBlocked(false);
      setBoardCards(room.board ?? []);
      setDeckSize(room.deckSize ?? 0);
      setPlayers(room.users);
      setSelectedCards([]);
      setSetResult(null);
      setRoundNotif("skipped");
      setTimeout(() => setRoundNotif(null), 1800);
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
    socket.on("board_updated", onBoardUpdated);
    socket.on("set_invalid", onSetInvalid);
    socket.on("set_blocked", onSetBlocked);
    socket.on("cards_added", onCardsAdded);
    socket.on("round_skipped", onRoundSkipped);
    socket.on("game_over", onGameOver);
    socket.on("error", onError);

    socket.emit("join_room", { roomId, playerName, playerId: getPlayerId() });

    return () => {
      socket.off("room_joined", onRoomJoined);
      socket.off("room_updated", onRoomUpdated);
      socket.off("game_started", onGameStarted);
      socket.off("board_updated", onBoardUpdated);
      socket.off("set_invalid", onSetInvalid);
      socket.off("set_blocked", onSetBlocked);
      socket.off("cards_added", onCardsAdded);
      socket.off("round_skipped", onRoundSkipped);
      socket.off("game_over", onGameOver);
      socket.off("error", onError);
      if (hasJoinedRef.current) {
        hasJoinedRef.current = false;
        socket.emit("leave_room");
      }
    };
  }, [roomId, playerName, navigate]);

  const handleStartGame = useCallback(() => {
    socket.emit("start_game");
  }, []);

  const handleCardClick = useCallback(
    (cardId) => {
      if (isBlocked || myRole === "spectator" || setResult) return;
      setSelectedCards((prev) => {
        if (prev.includes(cardId)) return prev.filter((id) => id !== cardId);
        if (prev.length >= 3) return prev;
        return [...prev, cardId];
      });
    },
    [isBlocked, myRole, setResult],
  );

  const handleSetSubmit = useCallback(() => {
    if (
      selectedCards.length !== 3 ||
      checkingRef.current ||
      isBlocked ||
      setResult
    )
      return;
    checkingRef.current = true;
    socket.emit("check_set", { cardIds: selectedCards });
  }, [selectedCards, isBlocked, setResult]);

  const handleClearSelection = useCallback(() => {
    if (setResult || isBlocked || selectedCards.length === 0) return;
    setSelectedCards([]);
  }, [setResult, isBlocked, selectedCards.length]);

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

  const displayTimeLeft = roundTimerEndsAt ? actualTimeLeft : null;

  return (
    <GameView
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
