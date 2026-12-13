import { describe, expect, it } from 'vitest'
import { list } from '../index.js'
import { relationship } from '../fields/index.js'
import type { OpenSaasConfig } from './types.js'
import { resolveForeignKeyOwnership } from './foreign-key-ownership.js'

function oneToOne(aClaims: boolean, bClaims: boolean) {
  const alpha = relationship({ ref: 'Beta.alpha', db: { foreignKey: aClaims || undefined } })
  const beta = relationship({ ref: 'Alpha.beta', db: { foreignKey: bClaims || undefined } })
  const cfg: OpenSaasConfig = {
    db: { provider: 'postgresql' },
    lists: {
      Alpha: list({ fields: { beta: alpha } }),
      Beta: list({ fields: { alpha: beta } }),
    },
  }
  return { cfg, alpha, beta }
}

describe('resolveForeignKeyOwnership', () => {
  it('answers owner for the side holding the foreign key', () => {
    const { cfg, alpha } = oneToOne(false, false)
    expect(resolveForeignKeyOwnership('Alpha', 'beta', alpha, cfg)).toEqual({ kind: 'owner' })
  })

  it('answers inverse for the side without it', () => {
    const { cfg, beta } = oneToOne(false, false)
    expect(resolveForeignKeyOwnership('Beta', 'alpha', beta, cfg)).toEqual({ kind: 'inverse' })
  })

  it('answers invalid with a reason when both ends claim the key', () => {
    const { cfg, alpha } = oneToOne(true, true)
    const answer = resolveForeignKeyOwnership('Alpha', 'beta', alpha, cfg)
    expect(answer.kind).toBe('invalid')
    if (answer.kind === 'invalid') expect(answer.reason).toContain('Only one side can store')
  })
})
