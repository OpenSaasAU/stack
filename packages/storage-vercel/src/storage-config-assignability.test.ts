import { describe, it } from 'vitest'
import type { BaseStorageConfig } from '@opensaas/stack-storage'
import type { VercelBlobStorageConfig } from './index.js'

describe('VercelBlobStorageConfig assignability', () => {
  it('is assignable to BaseStorageConfig', () => {
    const assertAssignable = (config: VercelBlobStorageConfig): BaseStorageConfig => config
    void assertAssignable
  })
})
