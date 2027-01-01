import { describe, expect, test, vi } from 'vitest'
import { lazyRecord } from './lazy-record.js'

const KEYS = new Map([
  ['User', null],
  ['Post', null],
])

describe('lazyRecord', () => {
  test('builds a value when it is first read, and only once', () => {
    const build = vi.fn((key: string) => ({ key }))
    const record = lazyRecord(KEYS, build)
    expect(build).not.toHaveBeenCalled()

    expect(record.User).toBe(record.User)
    expect(build.mock.calls).toEqual([['User']])
  })

  test('lists and answers for every key without building any', () => {
    const build = vi.fn((key: string) => key)
    const record = lazyRecord(KEYS, build)

    expect(Reflect.ownKeys(record)).toEqual(['User', 'Post'])
    expect('Post' in record).toBe(true)
    expect('Absent' in record).toBe(false)
    expect(record.Absent).toBeUndefined()
    expect(build).not.toHaveBeenCalled()
  })

  test('copies and enumerates like a plain record', () => {
    const record = lazyRecord(KEYS, (key) => key.toLowerCase())

    expect({ ...record }).toEqual({ User: 'user', Post: 'post' })
    expect(Object.entries(record)).toEqual([
      ['User', 'user'],
      ['Post', 'post'],
    ])
  })

  test('keeps a value a test double puts in place', () => {
    const record = lazyRecord(KEYS, () => ({ all: (): string => 'real' }))
    record.User = { all: () => 'double' }

    expect(record.User.all()).toBe('double')
    expect(record.Post.all()).toBe('real')
  })

  test('builds again after a build that threw', () => {
    const build = vi.fn<(key: string) => string>().mockImplementationOnce(() => {
      throw new Error('boom')
    })
    build.mockReturnValue('built')
    const record = lazyRecord(KEYS, build)

    expect(() => record.User).toThrow('boom')
    expect(record.User).toBe('built')
  })
})
