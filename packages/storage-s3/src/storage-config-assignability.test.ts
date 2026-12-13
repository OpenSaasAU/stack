import { describe, it } from 'vitest'
import type { BaseStorageConfig } from '@opensaas/stack-storage'
import type { S3StorageConfig } from './index.js'

describe('S3StorageConfig assignability', () => {
  it('is assignable to BaseStorageConfig', () => {
    const assertAssignable = (config: S3StorageConfig): BaseStorageConfig => config
    void assertAssignable
  })
})
