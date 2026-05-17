import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      // Forward all Socket.io traffic to the backend in development
      '/socket.io': {
        target:      'http://localhost:3001',
        ws:          true,    // proxy WebSocket upgrades
        changeOrigin: true,
      },
    },
  },
})
