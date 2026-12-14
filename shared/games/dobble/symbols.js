// Індекс у масиві = symbolId (0..56), файл = /dobble-icons/<name>.svg
export const SYMBOLS = Object.freeze([
  'dog',
  'cat',
  'frog',
  'octopus',
  'butterfly',
  'turtle',
  'elephant',
  'penguin',
  'bee',
  'snail',
  'crab',
  'whale',
  'cactus',
  'sunflower',
  'mushroom',
  'leaf',
  'star',
  'moon',
  'fire',
  'drop',
  'bolt',
  'rainbow',
  'apple',
  'banana',
  'grapes',
  'carrot',
  'pizza',
  'donut',
  'cheese',
  'watermelon',
  'cherry',
  'corn',
  'key',
  'lock',
  'bulb',
  'scissors',
  'clock',
  'balloon',
  'gift',
  'pin',
  'umbrella',
  'glasses',
  'crown',
  'bell',
  'candle',
  'magnet',
  'hammer',
  'bicycle',
  'rocket',
  'anchor',
  'sailboat',
  'guitar',
  'ball',
  'dice',
  'ghost',
  'skull',
  'heart',
])

export const SYMBOL_COUNT = SYMBOLS.length

export function getSymbolName(symbolId) {
  if (!Number.isInteger(symbolId) || symbolId < 0 || symbolId >= SYMBOL_COUNT) {
    return null
  }
  return SYMBOLS[symbolId]
}

export function getSymbolUrl(symbolId) {
  const name = getSymbolName(symbolId)
  return name ? `/dobble-icons/${name}.svg` : null
}
