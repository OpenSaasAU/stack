import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { access, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { image, file } from '../src/fields/index.js'
import { createStorageUtils } from '../src/runtime/index.js'
import type { FileMetadata, ImageMetadata } from '../src/config/types.js'

const BOOT = 120_000

function present<T>(value: T | null, what: string): T {
  if (value === null) throw new Error(`${what} returned null — denied, or not found`)
  return value
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function idOf(row: unknown): string {
  const id = isRecord(row) ? row.id : undefined
  if (typeof id !== 'string') throw new Error('expected a string id')
  return id
}

function pdfFile(name: string): File {
  return new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], name, { type: 'application/pdf' })
}

const PNG_BYTES = [
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0xda, 0x63, 0xfc, 0xff, 0xff, 0x3f,
  0x03, 0x00, 0x08, 0xfc, 0x02, 0xfe, 0xa7, 0x35, 0x81, 0x84, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
  0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
]

function pngFile(name: string): File {
  return new File([new Uint8Array(PNG_BYTES)], name, { type: 'image/png' })
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

let uploadDir: string
let otherUploadDir: string

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function buildConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    storage: {
      files: localStorage({ uploadDir, serveUrl: '/uploads' }),
      other: localStorage({ uploadDir: otherUploadDir, serveUrl: '/other' }),
    },
    lists: {
      Doc: {
        fields: {
          avatar: image({ storage: 'files', cleanupOnDelete: true, cleanupOnReplace: true }),
          attachment: file({ storage: 'files', cleanupOnDelete: true, cleanupOnReplace: true }),
        },
        access: { operation: OPEN },
      },
    },
  }
}

describe('image()/file() metadata trust and cleanup provider (issue #1619)', () => {
  let harness: TestContext
  let config: OpenSaasConfig

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'opensaas-storage-trust-'))
    otherUploadDir = await mkdtemp(join(tmpdir(), 'opensaas-storage-trust-other-'))
    config = buildConfig()
    harness = await createTestContext(config, null, { storage: createStorageUtils(config) })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
    await rm(uploadDir, { recursive: true, force: true })
    await rm(otherUploadDir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  describe('create', () => {
    it('refuses a metadata-shaped value from a non-privileged session, and writes nothing', async () => {
      const metadata: FileMetadata = {
        filename: 'x.pdf',
        originalFilename: 'x.pdf',
        url: '/uploads/x.pdf',
        mimeType: 'application/pdf',
        size: 1,
        uploadedAt: '',
        storageProvider: 'files',
      }

      await expect(
        harness.context.db.Doc.create({ data: { attachment: metadata } }),
      ).rejects.toThrow()

      const rows = await harness.context.sudo().db.Doc.all()
      expect(rows).toHaveLength(0)
    })

    it('accepts a metadata-shaped value under sudo, and stores it verbatim', async () => {
      const metadata: FileMetadata = {
        filename: 'x.pdf',
        originalFilename: 'x.pdf',
        url: '/uploads/x.pdf',
        mimeType: 'application/pdf',
        size: 1,
        uploadedAt: '',
        storageProvider: 'files',
      }

      const created = present(
        await harness.context.sudo().db.Doc.create({ data: { attachment: metadata } }),
        'sudo create',
      )
      expect(created.attachment).toEqual(metadata)
    })
  })

  describe('update: resubmitting the row’s own current value', () => {
    it('succeeds without re-uploading or deleting anything (single-column)', async () => {
      const created = present(
        await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
        'create',
      )
      const stored = present(created.attachment, 'Doc.attachment') as FileMetadata

      const updated = present(
        await harness.context.db.Doc.update({
          where: { id: idOf(created) },
          data: { attachment: stored },
        }),
        'resubmit update',
      )

      expect(updated.attachment).toEqual(stored)
      expect(await exists(join(uploadDir, stored.filename))).toBe(true)
    })
  })

  describe('update: a metadata value differing from the currently stored one', () => {
    it('throws for a traversal filename', async () => {
      const created = present(
        await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
        'create',
      )
      const forged: FileMetadata = {
        filename: '../../victim.txt',
        originalFilename: 'x',
        url: 'javascript:alert(1)',
        mimeType: 'text/plain',
        size: 1,
        uploadedAt: 'now',
        storageProvider: 'files',
      }

      await expect(
        harness.context.db.Doc.update({
          where: { id: idOf(created) },
          data: { attachment: forged },
        }),
      ).rejects.toThrow()
    })

    it('throws for a copy of another row’s real metadata', async () => {
      const rowA = present(
        await harness.context.db.Doc.create({ data: { avatar: pngFile('a.png') } }),
        'create A',
      )
      const rowB = present(
        await harness.context.db.Doc.create({ data: { avatar: pngFile('b.png') } }),
        'create B',
      )
      const metadataA = present(rowA.avatar, 'A.avatar') as ImageMetadata

      await expect(
        harness.context.db.Doc.update({
          where: { id: idOf(rowB) },
          data: { avatar: metadataA },
        }),
      ).rejects.toThrow()
    })

    const variantOf = (metadata: ImageMetadata) => ({
      thumb: { filename: metadata.filename, url: metadata.url, width: 1, height: 1, size: 1 },
    })

    it('throws for a variant added to the stored value, aimed at another row’s file', async () => {
      const victim = present(
        await harness.context.db.Doc.create({ data: { avatar: pngFile('a.png') } }),
        'create victim',
      )
      const own = present(
        await harness.context.db.Doc.create({ data: { avatar: pngFile('b.png') } }),
        'create own',
      )
      const theirs = present(victim.avatar, 'victim.avatar') as ImageMetadata
      const stored = present(own.avatar, 'own.avatar') as ImageMetadata

      await expect(
        harness.context.db.Doc.update({
          where: { id: idOf(own) },
          data: { avatar: { ...stored, transformations: variantOf(theirs) } },
        }),
      ).rejects.toThrow(/does not match its own currently stored value/)
    })

    it('throws for the stored value with its variants left out', async () => {
      const created = present(
        await harness.context.db.Doc.create({ data: { avatar: pngFile('a.png') } }),
        'create',
      )
      const stored = present(created.avatar, 'Doc.avatar') as ImageMetadata
      present(
        await harness.context.sudo().db.Doc.update({
          where: { id: idOf(created) },
          data: { avatar: { ...stored, transformations: variantOf(stored) } },
        }),
        'sudo update',
      )

      await expect(
        harness.context.db.Doc.update({
          where: { id: idOf(created) },
          data: { avatar: stored },
        }),
      ).rejects.toThrow(/does not match its own currently stored value/)
    })

    it('throws for a changed storageProvider', async () => {
      const created = present(
        await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
        'create',
      )
      const stored = present(created.attachment, 'Doc.attachment') as FileMetadata
      const tampered: FileMetadata = { ...stored, storageProvider: 'other' }

      await expect(
        harness.context.db.Doc.update({
          where: { id: idOf(created) },
          data: { attachment: tampered },
        }),
      ).rejects.toThrow()
    })
  })

  describe('reproduction from #1619', () => {
    it('cleanupOnDelete refuses to delete a planted traversal path, and the row delete still succeeds', async () => {
      const victimPath = join(uploadDir, '..', `victim-${Date.now()}.txt`)
      await writeFile(victimPath, 'do not delete me')

      const planted = present(
        await harness.context.sudo().db.Doc.create({
          data: {
            attachment: {
              filename: `../${victimPath.split('/').pop()}`,
              originalFilename: 'v',
              url: '/uploads/../victim.txt',
              mimeType: 'text/plain',
              size: 1,
              uploadedAt: '',
              storageProvider: 'files',
            },
          },
        }),
        'sudo plant',
      )

      const deleted = await harness.context.db.Doc.delete({ where: { id: idOf(planted) } })
      expect(deleted).not.toBeNull()
      expect(await exists(victimPath)).toBe(true)

      await rm(victimPath, { force: true })
    })
  })

  describe('cleanup uses the field’s configured provider, never the stored value’s', () => {
    const uploads = [
      ['file()', 'attachment', () => pdfFile('keep.pdf')],
      ['image()', 'avatar', () => pngFile('keep.png')],
    ] as const

    describe.each(uploads)(
      '%s with a stored storageProvider tampered to "other"',
      (_, key, make) => {
        async function tamperedRow(): Promise<{ id: string; path: string }> {
          const created = present(
            await harness.context.db.Doc.create({ data: { [key]: make() } }),
            'create',
          )
          const stored = present(created[key], `Doc.${key}`) as FileMetadata
          present(
            await harness.context.sudo().db.Doc.update({
              where: { id: idOf(created) },
              data: { [key]: { ...stored, storageProvider: 'other' } },
            }),
            'sudo tamper',
          )
          const path = join(uploadDir, stored.filename)
          expect(await exists(path)).toBe(true)
          return { id: idOf(created), path }
        }

        it('deletes the real file through "files" on delete', async () => {
          const { id, path } = await tamperedRow()

          present(await harness.context.db.Doc.delete({ where: { id } }), 'delete')

          expect(await exists(path)).toBe(false)
        })

        it('deletes the real file through "files" on replace', async () => {
          const { id, path } = await tamperedRow()

          present(
            await harness.context.db.Doc.update({ where: { id }, data: { [key]: make() } }),
            'replace',
          )

          expect(await exists(path)).toBe(false)
        })
      },
    )
  })
})

describe('user hooks compose with the built-in file()/image() hooks (issue #1796)', () => {
  let harness: TestContext
  let dir: string
  const calls: string[] = []

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'opensaas-storage-compose-'))
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      storage: { files: localStorage({ uploadDir: dir, serveUrl: '/uploads' }) },
      lists: {
        Doc: {
          fields: {
            attachment: file({
              storage: 'files',
              cleanupOnDelete: true,
              hooks: {
                resolveInput: ({ resolvedData, fieldKey }) => {
                  calls.push('resolveInput')
                  return resolvedData[fieldKey]
                },
                afterOperation: () => {
                  calls.push('afterOperation')
                },
              },
            }),
            avatar: image({
              storage: 'files',
              cleanupOnDelete: true,
              hooks: {
                resolveInput: ({ resolvedData, fieldKey }) => resolvedData[fieldKey],
                afterOperation: () => {
                  calls.push('imageAfterOperation')
                },
              },
            }),
          },
          access: { operation: OPEN },
        },
      },
    }
    harness = await createTestContext(config, null, { storage: createStorageUtils(config) })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
    await rm(dir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    calls.length = 0
    await harness.truncate()
  })

  it('still uploads a File when the user declares resolveInput', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const stored = present(created.attachment, 'attachment') as FileMetadata
    expect(await exists(join(dir, stored.filename))).toBe(true)
    expect(calls).toContain('resolveInput')
  })

  it('still refuses another row’s metadata when the user declares resolveInput', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const stored = present(created.attachment, 'attachment') as FileMetadata
    await expect(harness.context.db.Doc.create({ data: { attachment: stored } })).rejects.toThrow()
  })

  it('still cleans up a file on delete when the user declares afterOperation', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const stored = present(created.attachment, 'attachment') as FileMetadata
    await harness.context.db.Doc.delete({ where: { id: idOf(created) } })
    expect(await exists(join(dir, stored.filename))).toBe(false)
    expect(calls).toContain('afterOperation')
  })

  it('image(): upload, trust check and delete cleanup survive user hooks', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { avatar: pngFile('a.png') } }),
      'create',
    )
    const stored = present(created.avatar, 'avatar') as ImageMetadata
    expect(await exists(join(dir, stored.filename))).toBe(true)
    await expect(harness.context.db.Doc.create({ data: { avatar: stored } })).rejects.toThrow()
    await harness.context.db.Doc.delete({ where: { id: idOf(created) } })
    expect(await exists(join(dir, stored.filename))).toBe(false)
    expect(calls).toContain('imageAfterOperation')
  })
})

describe('user hook interplay with cleanup (issue #1796 review)', () => {
  let harness: TestContext
  let dir: string
  let rejectReplace = false
  let dropReplacement = false
  let failAfterOperation = false

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'opensaas-storage-interplay-'))
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      storage: { files: localStorage({ uploadDir: dir, serveUrl: '/uploads' }) },
      lists: {
        Doc: {
          fields: {
            attachment: file({
              storage: 'files',
              cleanupOnDelete: true,
              cleanupOnReplace: true,
              hooks: {
                resolveInput: ({ resolvedData, fieldKey, item }) => {
                  if (dropReplacement && item) return undefined
                  return rejectReplace && item ? item[fieldKey] : resolvedData[fieldKey]
                },
                afterOperation: () => {
                  if (failAfterOperation) throw new Error('user hook failed')
                },
              },
            }),
            avatar: image({
              storage: 'files',
              cleanupOnReplace: true,
              hooks: {
                resolveInput: ({ resolvedData, fieldKey, item }) =>
                  rejectReplace && item ? item[fieldKey] : resolvedData[fieldKey],
              },
            }),
          },
          access: { operation: OPEN },
        },
      },
    }
    harness = await createTestContext(config, null, { storage: createStorageUtils(config) })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
    await rm(dir, { recursive: true, force: true })
  })

  beforeEach(async () => {
    rejectReplace = false
    dropReplacement = false
    failAfterOperation = false
    await harness.truncate()
    for (const name of await readdir(dir)) await rm(join(dir, name), { force: true })
  })

  it('keeps the previous file when the user hook rejects a replacement', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const original = present(created.attachment, 'attachment') as FileMetadata
    rejectReplace = true
    await harness.context.db.Doc.update({
      where: { id: idOf(created) },
      data: { attachment: pdfFile('b.pdf') },
    })
    expect(await exists(join(dir, original.filename))).toBe(true)
    expect(await readdir(dir)).toEqual([original.filename])
  })

  it('deletes the rejected upload when the hook returns undefined', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const original = present(created.attachment, 'attachment') as FileMetadata
    dropReplacement = true
    await harness.context.db.Doc.update({
      where: { id: idOf(created) },
      data: { attachment: pdfFile('b.pdf') },
    })
    expect(await readdir(dir)).toEqual([original.filename])
  })

  it('image(): deletes the rejected upload and its variants when the hook retains the old image', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { avatar: pngFile('a.png') } }),
      'create',
    )
    const original = present(created.avatar, 'avatar') as ImageMetadata
    const before = await readdir(dir)
    rejectReplace = true
    await harness.context.db.Doc.update({
      where: { id: idOf(created) },
      data: { avatar: pngFile('b.png') },
    })
    expect(await readdir(dir)).toEqual(before)
    expect(before).toContain(original.filename)
  })

  it('keeps both files accounted for when the update rolls back', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const original = present(created.attachment, 'attachment') as FileMetadata
    rejectReplace = true
    failAfterOperation = true
    await expect(
      harness.context.db.Doc.update({
        where: { id: idOf(created) },
        data: { attachment: pdfFile('b.pdf') },
      }),
    ).rejects.toThrow()
    expect(await readdir(dir)).toEqual([original.filename])
  })

  it('does not delete the file when a throwing the delete back', async () => {
    const created = present(
      await harness.context.db.Doc.create({ data: { attachment: pdfFile('a.pdf') } }),
      'create',
    )
    const stored = present(created.attachment, 'attachment') as FileMetadata
    failAfterOperation = true
    await expect(harness.context.db.Doc.delete({ where: { id: idOf(created) } })).rejects.toThrow()
    expect(await exists(join(dir, stored.filename))).toBe(true)
  })
})
