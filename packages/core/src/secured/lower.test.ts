import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.doUnmock('@prisma/orm-postgres/orm-client')
  vi.doUnmock('@prisma/orm-family-sql/relational-core/expression')
  vi.doUnmock('@prisma/orm-postgres/relational-core/ast')
  vi.resetModules()
})

describe('whereCombinators', () => {
  it('does not cache a rejected import — the next call retries', async () => {
    vi.doMock('@prisma/orm-postgres/orm-client', () => {
      throw new Error('transient import failure')
    })
    vi.resetModules()
    const { whereCombinators } = await import('./lower.js')

    await expect(whereCombinators()).rejects.toThrow()

    const and = vi.fn()
    const or = vi.fn()
    const not = vi.fn()
    const all = vi.fn()
    vi.doUnmock('@prisma/orm-postgres/orm-client')
    vi.doMock('@prisma/orm-postgres/orm-client', () => ({ and, or, not, all }))

    await expect(whereCombinators()).resolves.toEqual({ and, or, not, all })
  })

  it('caches a successful import — one import call across repeated callers', async () => {
    const and = vi.fn()
    const or = vi.fn()
    const not = vi.fn()
    const all = vi.fn()
    const factory = vi.fn(() => ({ and, or, not, all }))
    vi.doMock('@prisma/orm-postgres/orm-client', factory)
    vi.resetModules()
    const { whereCombinators } = await import('./lower.js')

    const first = await whereCombinators()
    const second = await whereCombinators()

    expect(first).toBe(second)
    expect(factory).toHaveBeenCalledTimes(1)
  })
})

describe('vectorLowering', () => {
  it('does not cache a rejected import — the next call retries', async () => {
    vi.doMock('@prisma/orm-family-sql/relational-core/expression', () => {
      throw new Error('transient import failure')
    })
    vi.resetModules()
    const { vectorLowering } = await import('./lower.js')

    await expect(vectorLowering()).rejects.toThrow()

    vi.doUnmock('@prisma/orm-family-sql/relational-core/expression')
    vi.doMock('@prisma/orm-family-sql/relational-core/expression', () => ({
      buildOperation: vi.fn(() => ({ buildAst: vi.fn() })),
      codecOf: vi.fn(),
      toExpr: vi.fn(),
      param: vi.fn(),
    }))
    vi.doMock('@prisma/orm-postgres/relational-core/ast', () => ({
      BinaryExpr: vi.fn(),
      OrderByItem: { asc: vi.fn() },
    }))

    await expect(vectorLowering()).resolves.toEqual({
      order: expect.any(Function),
      bound: expect.any(Function),
    })
  })
})
