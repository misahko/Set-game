import { lazy } from "react";
import { setGameModule } from "@shared/games/set/index.js";
import { dobbleGameModule } from "@shared/games/dobble/index.js";

export const CLIENT_GAMES = Object.freeze({
  [setGameModule.id]: {
    id: setGameModule.id,
    name: setGameModule.name,
    icon: "🃏",
    mode: "Мультиплеєр",
    description: setGameModule.description,
    minPlayers: setGameModule.minPlayers,
    maxPlayers: setGameModule.maxPlayers,
    howToPlay: setGameModule.howToPlay,
    Component: lazy(() => import("./set/SetGameScreen.jsx")),
  },
  [dobbleGameModule.id]: {
    id: dobbleGameModule.id,
    name: dobbleGameModule.name,
    icon: "🎯",
    mode: "Режим «Вежа»",
    description: dobbleGameModule.description,
    minPlayers: dobbleGameModule.minPlayers,
    maxPlayers: dobbleGameModule.maxPlayers,
    howToPlay: dobbleGameModule.howToPlay,
    Component: lazy(() => import("./dobble/DobbleGameScreen.jsx")),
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
