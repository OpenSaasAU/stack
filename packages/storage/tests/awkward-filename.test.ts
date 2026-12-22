import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { createTestContext } from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { file } from '../src/fields/index.js'
import { LocalStorageProvider } from '../src/providers/local.js'
import { createStorageUtils } from '../src/runtime/index.js'
import {
  AWKWARD_FILENAME,
  keepsAnAwkwardStableFilenameReachable,
} from './awkward-filename-contract.js'

describe('an awkward stable filename on the local provider', () => {
  let uploadDir: string

  beforeEach(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'opensaas-awkward-name-'))
  })

  afterEach(async () => {
    await rm(uploadDir, { recursive: true, force: true })
  })

  const stable = () => localStorage({ uploadDir, serveUrl: '/', generateUniqueFilenames: false })

  keepsAnAwkwardStableFilenameReachable(() => ({
    provider: new LocalStorageProvider({ ...stable(), serveUrl: '' }),
    storedKeys: () => readdir(uploadDir),
    readKey: (key) => readFile(join(uploadDir, key), 'utf8').catch(() => undefined),
  }))

  it('leaves no file behind when the name has no URL', async () => {
    const provider = new LocalStorageProvider(stable())
    await expect(provider.upload(Buffer.from('x'), 'broken-\ud800.txt')).rejects.toThrow()
    expect(await readdir(uploadDir)).toEqual([])
  })

  it('is accepted by a file field, replaced and cleaned up', async () => {
    const open = { query: () => true, create: () => true, update: () => true, delete: () => true }
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      storage: { files: { ...stable(), serveUrl: '/uploads' } },
      lists: {
        Doc: {
          fields: { attachment: file({ storage: 'files', cleanupOnDelete: true }) },
          access: { operation: open },
        },
      },
    }
    const harness = await createTestContext(config, null, { storage: createStorageUtils(config) })
    try {
      const attachment = new File([new Uint8Array([0xff, 0xd8, 0xff])], AWKWARD_FILENAME, {
        type: 'image/jpeg',
      })
      const doc = await harness.context.db.Doc.create({ data: { attachment } })
      expect(doc?.attachment).toMatchObject({
        filename: AWKWARD_FILENAME,
        url: '/uploads/My%20Photo%20%231%20100%25%3F.jpg',
      })

      const saved = await harness.context.db.Doc.update({
        where: { id: doc?.id },
        data: { attachment: doc?.attachment },
      })
      expect(saved?.attachment).toEqual(doc?.attachment)

      await harness.context.db.Doc.delete({ where: { id: doc?.id } })
      expect(await readdir(uploadDir)).toEqual([])
    } finally {
      await harness.close()
    }
  }, 120_000)
})
