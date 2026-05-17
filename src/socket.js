import { io } from 'socket.io-client'

// Empty string = connect to the current page's origin.
// • Dev:  Vite proxies /socket.io → localhost:3001  (see vite.config.js)
// • Prod: Express serves everything on the same port, no proxy needed
const socket = io({
  autoConnect:          false,
  reconnectionAttempts: 5,
  reconnectionDelay:    1000,
})

export default socket
