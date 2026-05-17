import { useEffect } from 'react'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import MainMenu from './pages/MainMenu'
import GameRoom from './pages/GameRoom'
import socket  from './socket'

export default function App() {
  useEffect(() => {
    socket.connect()
    return () => { socket.disconnect() }
  }, [])

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/"              element={<MainMenu />} />
        <Route path="/room/:roomId"  element={<GameRoom />} />
      </Routes>
    </BrowserRouter>
  )
}
