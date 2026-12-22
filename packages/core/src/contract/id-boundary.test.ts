import { describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { text } from '../fields/index.js'
import { listIdColumn, parseListId } from './id-boundary.js'

const UUID = '019606b0-1f36-7000-8000-0000000000ab'
const CUID = 'p1a2b3c4d5e6f7g8h9i0j1k2'

function config(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Post: { fields: { title: text() }, db: { idField: 'int autoincrement' } },
      User: { fields: { name: text() } },
      Tag: { fields: { name: text() }, db: { idField: 'cuid2' } },
      Legacy: { fields: { name: text() }, db: { idField: 'cuid' } },
      Settings: { fields: { name: text() }, isSingleton: true },
    },
  }
}

describe('the contract-driven id boundary (ADR-0048)', () => {
  test('reads the id column strategy per list, over the config default', () => {
    expect(listIdColumn(config(), 'Post')?.strategy).toBe('int autoincrement')
    expect(listIdColumn(config(), 'User')?.strategy).toBe('uuid7')
    expect(listIdColumn(config(), 'Tag')?.strategy).toBe('cuid2')
    expect(listIdColumn(config(), 'Settings')?.strategy).toBe('singleton')
    expect(listIdColumn(config(), 'Nowhere')).toBeNull()
  })

  test('an integer-keyed list parses to a number and refuses anything else', () => {
    expect(parseListId(config(), 'Post', '12')).toEqual({ ok: true, value: 12 })
    expect(parseListId(config(), 'Post', 12)).toEqual({ ok: true, value: 12 })
    expect(parseListId(config(), 'Post', 'not-an-int')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', '12.5')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', '')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', '9007199254740993')).toEqual({ ok: false })
  })

  test('an integer id is bounded by the int4 column, not by the JS safe range', () => {
    expect(parseListId(config(), 'Post', '2147483647')).toEqual({ ok: true, value: 2147483647 })
    expect(parseListId(config(), 'Post', '-2147483648')).toEqual({ ok: true, value: -2147483648 })
    expect(parseListId(config(), 'Post', '2147483648')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', '3000000000')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', '-2147483649')).toEqual({ ok: false })
    expect(parseListId(config(), 'Post', 3_000_000_000)).toEqual({ ok: false })
    expect(parseListId(config(), 'Settings', '2147483648')).toEqual({ ok: false })
  })

  test('a singleton is integer-keyed regardless of the config default', () => {
    expect(parseListId(config(), 'Settings', '1')).toEqual({ ok: true, value: 1 })
    expect(parseListId(config(), 'Settings', 'one')).toEqual({ ok: false })
  })

  test('a uuid-keyed list refuses a value its column could not hold', () => {
    expect(parseListId(config(), 'User', UUID)).toEqual({ ok: true, value: UUID })
    expect(parseListId(config(), 'User', 'not-a-uuid')).toEqual({ ok: false })
    expect(parseListId(config(), 'User', 12)).toEqual({ ok: false })
  })

  test('a cuid2-keyed list refuses a value its column could not hold', () => {
    expect(parseListId(config(), 'Tag', CUID)).toEqual({ ok: true, value: CUID })
    expect(parseListId(config(), 'Tag', CUID.slice(0, 23))).toEqual({ ok: false })
    expect(parseListId(config(), 'Tag', UUID)).toEqual({ ok: false })
  })

  test('a cuid-keyed list accepts whatever id its adopted text column already holds', () => {
    const v1 = 'ckx1a2b3c4d5e6f7g8h9i0j1k'
    const betterAuth = 'Zk3nQ8vT1mWc5xLr7bYp0dHs2gJf9aEu'
    expect(listIdColumn(config(), 'Legacy')?.strategy).toBe('cuid')
    expect(parseListId(config(), 'Legacy', v1)).toEqual({ ok: true, value: v1 })
    expect(parseListId(config(), 'Legacy', CUID)).toEqual({ ok: true, value: CUID })
    expect(parseListId(config(), 'Legacy', UUID)).toEqual({ ok: true, value: UUID })
    expect(parseListId(config(), 'Legacy', betterAuth)).toEqual({ ok: true, value: betterAuth })
  })

  test('a cuid-keyed list refuses what a text column cannot hold as an id', () => {
    expect(parseListId(config(), 'Legacy', '')).toEqual({ ok: false })
    expect(parseListId(config(), 'Legacy', 'a\0b')).toEqual({ ok: false })
    expect(parseListId(config(), 'Legacy', 12)).toEqual({ ok: false })
  })

  test('an id for a list the config does not declare is refused', () => {
    expect(parseListId(config(), 'Nowhere', UUID)).toEqual({ ok: false })
    expect(parseListId(config(), 'constructor', '1')).toEqual({ ok: false })
  })
})
