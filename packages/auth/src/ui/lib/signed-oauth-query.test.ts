import { describe, it, expect } from 'vitest'
import { signedOAuthQuery } from './signed-oauth-query.js'

describe('signedOAuthQuery', () => {
  it('keeps only signed params', () => {
    expect(signedOAuthQuery('?client_id=a&ba_param=client_id&x=1&sig=s')).toBe(
      'client_id=a&ba_param=client_id&sig=s',
    )
  })
  it('is empty without a signed query', () => {
    expect(signedOAuthQuery('?x=1')).toBe('')
  })
})
