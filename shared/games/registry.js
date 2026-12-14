import { setGameModule } from './set/index.js'
import { dobbleGameModule } from './dobble/index.js'

export const GAME_MODULES = Object.freeze({
  [setGameModule.id]: setGameModule,
  [dobbleGameModule.id]: dobbleGameModule,
})

export const DEFAULT_GAME_ID = setGameModule.id

export function getGameModule(gameId, registry = GAME_MODULES) {
  if (typeof gameId !== 'string' || !Object.hasOwn(registry, gameId)) {
    return null
  }
  return registry[gameId]
}

export function listGames(registry = GAME_MODULES) {
  return Object.values(registry).map((mod) => ({
    id: mod.id,
    name: mod.name,
    description: mod.description,
    minPlayers: mod.minPlayers,
    maxPlayers: mod.maxPlayers,
    howToPlay: mod.howToPlay,
  }))
}
