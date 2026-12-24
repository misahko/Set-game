import { useEffect } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import MainMenu from "./pages/MainMenu";
import GameRoom from "./pages/GameRoom";
import socket from "./socket";
import { CLIENT_GAME_LIST, getClientGame } from "./games/registry";
import { LAST_GAME_KEY, readStorage } from "./utils/storage";

function RootGameRedirect() {
  const savedId = readStorage(LAST_GAME_KEY, "");
  const targetId = getClientGame(savedId)
    ? savedId
    : CLIENT_GAME_LIST[0].id;
  return <Navigate to={`/games/${targetId}`} replace />;
}

export default function App() {
  useEffect(() => {
    socket.connect();
    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RootGameRedirect />} />
        <Route path="/games" element={<RootGameRedirect />} />
        <Route path="/games/:gameId" element={<MainMenu />} />
        <Route path="/room/:roomId" element={<GameRoom />} />
        <Route path="*" element={<RootGameRedirect />} />
      </Routes>
    </BrowserRouter>
  );
}
