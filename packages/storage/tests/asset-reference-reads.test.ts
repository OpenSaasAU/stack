import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { file, image } from '../src/fields/index.js'
import { createStorageUtils } from '../src/runtime/index.js'

const BOOT = 120_000
const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }
const pdf = (name: string) =>
  new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], name, { type: 'application/pdf' })

const stored = (name: string) => ({
  filename: name,
  originalFilename: name,
  url: `/uploads/${encodeURIComponent(name)}`,
  mimeType: 'application/pdf',
  size: 4,
  uploadedAt: '2026-01-01T00:00:00.000Z',
  storageProvider: 'files',
})

describe.each([
  ['a JSON column', undefined],
  ['Keystone columns', { columns: 'keystone' as const }],
])('the reference check over %s', (_label, db) => {
  let harness: TestContext
  let uploadDir: string
  let rowsRead = 0

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'opensaas-storage-reads-'))
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      storage: {
        files: localStorage({ uploadDir, serveUrl: '/uploads', generateUniqueFilenames: false }),
      },
      lists: {
        Doc: {
          fields: {
            attachment: file({
              storage: 'files',
              cleanupOnDelete: true,
              cleanupOnReplace: true,
              ...(db && { db }),
            }),
          },
          access: { operation: OPEN },
        },
        Photo: {
          fields: { pic: image({ storage: 'files', cleanupOnDelete: true, ...(db && { db }) }) },
          access: { operation: OPEN },
        },
      },
    }
    harness = await createTestContext(config, null, {
      storage: createStorageUtils(config),
      middleware: [
        {
          name: 'count-rows',
          onRow: async () => {
            rowsRead += 1
          },
        },
      ],
    })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
    await rm(uploadDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    await harness.truncate()
    for (const name of await readdir(uploadDir)) await rm(join(uploadDir, name), { force: true })
  })

  async function addDocs(count: number, prefix: string) {
    for (let index = 0; index < count; index += 1) {
      await harness.context.sudo().db.Doc.create({
        data: { attachment: stored(`${prefix}-${index}.pdf`) },
      })
    }
  }

  async function rowsReadBy(run: () => Promise<unknown>): Promise<number> {
    rowsRead = 0
    await run()
    return rowsRead
  }

  async function uploadReplaceAndDelete(name: string) {
    const doc = await harness.context.db.Doc.create({ data: { attachment: pdf(`${name}.pdf`) } })
    if (doc === null) throw new Error('create denied')
    await harness.context.db.Doc.update({
      where: { id: doc.id },
      data: { attachment: pdf(`${name}-2.pdf`) },
    })
    await harness.context.db.Doc.delete({ where: { id: doc.id } })
  }

  it('reads no more rows when the list is longer', async () => {
    const alone = await rowsReadBy(() => uploadReplaceAndDelete('first'))
    await addDocs(25, 'other')
    const among = await rowsReadBy(() => uploadReplaceAndDelete('second'))

    expect(among).toBe(alone)
    expect(await readdir(uploadDir)).toEqual([])
  })

  it.each(['say "hi" 100%_$1.pdf', "o'brien é 写真.pdf"])(
    'keeps %s while a copied row holds it, and removes it with the last',
    async (name) => {
      const metadata = stored(name)
      await writeFile(join(uploadDir, name), 'x')
      const first = await harness.context.sudo().db.Doc.create({ data: { attachment: metadata } })
      const copy = await harness.context.sudo().db.Doc.create({ data: { attachment: metadata } })
      if (first === null || copy === null) throw new Error('create denied')

      await harness.context.db.Doc.delete({ where: { id: copy.id } })
      expect(await readdir(uploadDir)).toEqual([name])

      await harness.context.db.Doc.delete({ where: { id: first.id } })
      expect(await readdir(uploadDir)).toEqual([])
    },
  )

  it('removes a file whose name only resembles one another row holds', async () => {
    await writeFile(join(uploadDir, 'a_b.pdf'), 'x')
    const row = await harness.context
      .sudo()
      .db.Doc.create({ data: { attachment: stored('a_b.pdf') } })
    if (row === null) throw new Error('create denied')
    for (const name of ['aXb.pdf', 'a_b.pdf.bak', 'A_B.pdf']) {
      await harness.context.sudo().db.Doc.create({ data: { attachment: stored(name) } })
    }

    await harness.context.db.Doc.delete({ where: { id: row.id } })
    expect(await readdir(uploadDir)).toEqual([])
  })

  it('keeps an image a copied row still holds', async () => {
    const metadata = { ...stored('pic.png'), mimeType: 'image/png', width: 1, height: 1 }
    await writeFile(join(uploadDir, 'pic.png'), 'x')
    const first = await harness.context.sudo().db.Photo.create({ data: { pic: metadata } })
    const copy = await harness.context.sudo().db.Photo.create({ data: { pic: metadata } })
    if (first === null || copy === null) throw new Error('create denied')

    await harness.context.db.Photo.delete({ where: { id: copy.id } })
    expect(await readdir(uploadDir)).toEqual(['pic.png'])

    await harness.context.db.Photo.delete({ where: { id: first.id } })
    expect(await readdir(uploadDir)).toEqual([])
  })
})
