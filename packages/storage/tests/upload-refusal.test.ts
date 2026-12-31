import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { UsageError, ValidationError, type OpenSaasConfig } from '@opensaas/stack-core'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { file } from '../src/fields/index.js'
import { createStorageUtils } from '../src/runtime/index.js'

const BOOT = 120_000

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  storage: { files: localStorage({ uploadDir: '/unused', serveUrl: '/uploads' }) },
  lists: {
    Doc: {
      fields: { attachment: file({ storage: 'files' }) },
      access: { operation: { query: () => true, create: () => true } },
    },
  },
}

describe('an upload that is refused', () => {
  const uploadFile = vi.fn()
  let harness: TestContext

  beforeAll(async () => {
    const storage = { ...createStorageUtils(config), uploadFile }
    harness = await createTestContext(config, null, { storage })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  async function refusalOf(thrown: Error): Promise<unknown> {
    uploadFile.mockRejectedValueOnce(thrown)
    const attachment = new File(['a'], 'a.txt', { type: 'text/plain' })
    return await harness.context.db.Doc.create({ data: { attachment } }).catch(
      (error: unknown) => error,
    )
  }

  it('names the field when the message is for a person', async () => {
    const refusal = await refusalOf(new ValidationError(['File is too large']))
    expect(refusal).toMatchObject({ fieldErrors: { attachment: 'File is too large' } })
  })

  it('stays a UsageError when the calling code is at fault', async () => {
    const misuse = new UsageError(['No such provider option'])
    expect(await refusalOf(misuse)).toBe(misuse)
  })
})
