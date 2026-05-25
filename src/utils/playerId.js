const KEY = 'set_player_id'

export function getPlayerId() {
  let id = localStorage.getItem(KEY)
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
    localStorage.setItem(KEY, id)
  }
  return id
}
