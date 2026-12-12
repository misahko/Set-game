export {
  SHAPES,
  COLORS,
  SHADINGS,
  COUNTS,
  createDeck,
  shuffle,
  generateDeck,
  isSet,
  boardHasSet,
} from './gameLogic.js'

export {
  INITIAL_BOARD_SIZE,
  DEAL_COUNT,
  SET_SIZE,
  isGameOver,
  ensureSetOnBoard,
  dealInitialBoard,
  incrementPlayerScore,
  rankPlayersByScore,
  areAllActivePlayersBlocked,
  resolveAllBlocked,
  evaluateSetClaim,
  dealTimerCards,
} from './rules.js'

export { HOW_TO_PLAY } from './howToPlay.js'
export { DEFAULT_ROUND_TIMEOUT_MS, setGameModule } from './module.js'
