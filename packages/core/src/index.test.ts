import { describe, it, expect } from 'vitest'
import * as core from './index.js'
import * as internal from './internal.js'

describe('the fragment API is deleted', () => {
  const names = [
    'defineFragment',
    'runQuery',
    'runQueryOne',
    'buildInclude',
    'pickFields',
    'isFragment',
    'buildFieldSelectionScope',
  ]

  it.each(names)('the root entry point exports no %s', (name) => {
    expect(name in core).toBe(false)
  })

  it.each(names)('the internal entry point exports no %s', (name) => {
    expect(name in internal).toBe(false)
  })

  it('is asserted against entry points that do export things', () => {
    expect('config' in core).toBe(true)
    expect(Object.keys(internal).length).toBeGreaterThan(0)
  })
})
