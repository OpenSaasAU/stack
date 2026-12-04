import { describe, expect, test } from 'vitest'
import { withCloseFailure } from './context.js'

describe('withCloseFailure', () => {
  test('attaches a close failure to the original error as its cause', () => {
    const original = new Error('invalid session')
    const closeError = new Error('close failed')

    const result = withCloseFailure(original, closeError)

    expect(result).toBe(original)
    expect(original.cause).toBe(closeError)
  })

  test('keeps a cause the original already carries', () => {
    const rootCause = new Error('root')
    const original = new Error('invalid session', { cause: rootCause })

    withCloseFailure(original, new Error('close failed'))

    expect(original.cause).toBe(rootCause)
  })

  test('wraps a non-Error failure together with the close failure', () => {
    const closeError = new Error('close failed')

    const result = withCloseFailure('boom', closeError)

    expect(result).toBeInstanceOf(Error)
    if (!(result instanceof Error)) return
    expect(result.cause).toBeInstanceOf(AggregateError)
  })
})
