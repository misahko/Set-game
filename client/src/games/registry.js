import { lazy } from "react";
import { setGameModule } from "@shared/games/set/index.js";

export const CLIENT_GAMES = Object.freeze({
  [setGameModule.id]: {
    id: setGameModule.id,
    name: setGameModule.name,
    description: setGameModule.description,
    minPlayers: setGameModule.minPlayers,
    maxPlayers: setGameModule.maxPlayers,
    howToPlay: setGameModule.howToPlay,
    Component: lazy(() => import("./set/SetGameScreen.jsx")),
  },
});

export const CLIENT_GAME_LIST = Object.freeze(Object.values(CLIENT_GAMES));

export const DEFAULT_GAME_ID = setGameModule.id;

export function getClientGame(gameId) {
  if (typeof gameId !== "string" || !Object.hasOwn(CLIENT_GAMES, gameId)) {
    return null;
  }
  return CLIENT_GAMES[gameId];
}
