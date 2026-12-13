import { describe, it } from 'vitest'
import type { BaseStorageConfig, LocalStorageConfig } from './types.js'

describe('storage provider config assignability', () => {
  it('LocalStorageConfig is assignable to BaseStorageConfig', () => {
    const assertAssignable = (config: LocalStorageConfig): BaseStorageConfig => config
    void assertAssignable
  })
})
