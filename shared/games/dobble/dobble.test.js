import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  SYMBOLS,
  SYMBOL_COUNT,
  getSymbolName,
  getSymbolUrl,
} from './symbols.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ICONS_DIR = path.resolve(__dirname, '../../../client/public/dobble-icons')

describe('Dobble symbols and SVG icon assets', () => {
  it('defines 57 unique lowercase symbol names', () => {
    assert.equal(SYMBOLS.length, 57)
    assert.equal(SYMBOL_COUNT, 57)

    const unique = new Set(SYMBOLS)
    assert.equal(unique.size, 57)

    for (const name of SYMBOLS) {
      assert.equal(typeof name, 'string')
      assert.match(name, /^[a-z0-9-]+$/)
    }
  })

  it('has all 57 valid SVG icon files and no stray files in client/public/dobble-icons', () => {
    const entries = fs.readdirSync(ICONS_DIR).sort()
    const expected = SYMBOLS.map((name) => `${name}.svg`).sort()

    assert.deepEqual(entries, expected)

    for (const name of SYMBOLS) {
      const filePath = path.join(ICONS_DIR, `${name}.svg`)
      const content = fs.readFileSync(filePath, 'utf8')
      assert.ok(content.length > 0, `${name}.svg should not be empty`)
      assert.ok(content.includes('<svg'), `${name}.svg should contain <svg`)
    }
  })

  it('maps symbolId to symbol name and icon URL safely', () => {
    assert.equal(getSymbolName(0), 'dog')
    assert.equal(getSymbolName(56), 'heart')
    assert.equal(getSymbolUrl(0), '/dobble-icons/dog.svg')
    assert.equal(getSymbolUrl(56), '/dobble-icons/heart.svg')

    assert.equal(getSymbolName(-1), null)
    assert.equal(getSymbolName(57), null)
    assert.equal(getSymbolName(1.5), null)
    assert.equal(getSymbolName('0'), null)
    assert.equal(getSymbolUrl(-1), null)
    assert.equal(getSymbolUrl(57), null)
  })
})
