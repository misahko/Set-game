import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { setGameModule } from './set/index.js'
import { dobbleGameModule } from './dobble/index.js'
import {
  GAME_MODULES,
  DEFAULT_GAME_ID,
  getGameModule,
  listGames,
} from './registry.js'

describe('shared game registry', () => {
  it('registers set and dobble with expected player limits and rejects unknown or prototype-key gameIds', () => {
    assert.equal(DEFAULT_GAME_ID, 'set')

    assert.equal(getGameModule('set'), setGameModule)
    assert.equal(getGameModule('dobble'), dobbleGameModule)
    assert.equal(GAME_MODULES.set, setGameModule)
    assert.equal(GAME_MODULES.dobble, dobbleGameModule)

    assert.equal(getGameModule('unknown-game'), null)
    assert.equal(getGameModule(''), null)
    assert.equal(getGameModule(null), null)
    assert.equal(getGameModule(undefined), null)
    assert.equal(getGameModule('__proto__'), null)
    assert.equal(getGameModule('constructor'), null)
    assert.equal(getGameModule('toString'), null)

    const games = listGames()
    const setEntry = games.find((g) => g.id === 'set')
    const dobbleEntry = games.find((g) => g.id === 'dobble')

    assert.ok(setEntry)
    assert.equal(setEntry.name, 'SET')
    assert.equal(setEntry.minPlayers, 2)
    assert.equal(setEntry.maxPlayers, 4)
    assert.ok(Array.isArray(setEntry.howToPlay) && setEntry.howToPlay.length === 3)

    assert.ok(dobbleEntry)
    assert.equal(dobbleEntry.name, 'Dobble')
    assert.equal(dobbleEntry.minPlayers, 2)
    assert.equal(dobbleEntry.maxPlayers, 4)
    assert.ok(
      Array.isArray(dobbleEntry.howToPlay) && dobbleEntry.howToPlay.length === 3,
    )
  })
})
