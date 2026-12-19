import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { file, image } from '../src/fields/index.js'
import { createStorageUtils } from '../src/runtime/index.js'

const BOOT = 120_000

const OPEN = { query: () => true, create: () => true, update: () => true }

let uploadDir: string

function buildConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    storage: { files: localStorage({ uploadDir, serveUrl: '/uploads' }) },
    lists: {
      Post: {
        fields: {
          attachment: file({
            storage: 'files',
            validation: { acceptedMimeTypes: ['application/pdf'], maxFileSize: 1024 },
          }),
          avatar: image({ storage: 'files' }),
        },
        access: { operation: OPEN },
      },
    },
  }
}

describe('a refused upload through the admin server action', () => {
  let harness: TestContext

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'opensaas-upload-refusal-'))
    const config = buildConfig()
    harness = await createTestContext(config, null, { storage: createStorageUtils(config) })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
    await rm(uploadDir, { recursive: true, force: true })
  })

  it('shows a refused type on the field instead of an internal error', async () => {
    const html = new File(['<p>x</p>'], 'x.html', { type: 'text/html' })
    const result = await harness.context.serverAction({
      listKey: 'Post',
      action: 'create',
      data: { attachment: html },
    })

    expect(result).toMatchObject({ success: false })
    expect(JSON.stringify(result)).not.toContain('internal error')
    expect(result).toMatchObject({
      fieldErrors: { attachment: expect.stringContaining('text/html') },
    })
  })

  it('shows an oversized file on the field', async () => {
    const big = new File([new Uint8Array(4096)], 'big.pdf', { type: 'application/pdf' })
    const result = await harness.context.serverAction({
      listKey: 'Post',
      action: 'create',
      data: { attachment: big },
    })

    expect(result).toMatchObject({ fieldErrors: { attachment: expect.any(String) } })
  })

  it('shows a file that is not an image on the image field', async () => {
    const notImage = new File(['plain'], 'a.png', { type: 'image/png' })
    const result = await harness.context.serverAction({
      listKey: 'Post',
      action: 'create',
      data: { avatar: notImage },
    })

    expect(result).toMatchObject({
      fieldErrors: { avatar: expect.stringContaining('not a recognized image format') },
    })
  })
})
