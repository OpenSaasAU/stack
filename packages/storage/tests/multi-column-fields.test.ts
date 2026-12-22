import { describe, it, expect, vi } from 'vitest'
import { validateFieldConfig, type OpenSaasConfig } from '@opensaas/stack-core'
import { image, file } from '../src/fields/index.js'
import { FILE_COLUMN_PARTS } from '../src/utils/multi-column.js'
import type { ImageMetadata, FileMetadata } from '../src/config/types.js'

const CONFIG: OpenSaasConfig = { db: { provider: 'postgresql' }, lists: {} }

function fakeFile(bytes = [1, 2, 3]): File {
  return {
    name: 'photo.png',
    type: 'image/png',
    size: bytes.length,
    arrayBuffer: async () => new Uint8Array(bytes).buffer,
  } as unknown as File
}

function makeContext() {
  const uploadImage = vi.fn(async (): Promise<ImageMetadata> => ({
    filename: 'new.png',
    originalFilename: 'photo.png',
    url: '/uploads/new.png',
    mimeType: 'image/png',
    size: 3,
    width: 10,
    height: 10,
    uploadedAt: new Date().toISOString(),
    storageProvider: 'images',
  }))
  const uploadFile = vi.fn(async (): Promise<FileMetadata> => ({
    filename: 'new.pdf',
    originalFilename: 'doc.pdf',
    url: '/uploads/new.pdf',
    mimeType: 'application/pdf',
    size: 3,
    uploadedAt: new Date().toISOString(),
    storageProvider: 'documents',
  }))
  return {
    context: { storage: { uploadImage, uploadFile, deleteImage: vi.fn(), deleteFile: vi.fn() } },
    uploadImage,
    uploadFile,
  }
}

describe('image() / file() multi-column mode', () => {
  describe('single-column default is unchanged', () => {
    it('image() default has no multi-column methods', () => {
      const field = image({ storage: 'images' })
      expect(field.getColumnNames).toBeUndefined()
      expect(field.assembleColumns).toBeUndefined()
      expect(field.splitColumns).toBeUndefined()
    })

    it('file() default has no multi-column methods', () => {
      const field = file({ storage: 'documents' })
      expect(field.getColumnNames).toBeUndefined()
      expect(field.assembleColumns).toBeUndefined()
      expect(field.splitColumns).toBeUndefined()
    })
  })

  describe('the contract descriptor', () => {
    it.each([
      ['file', file],
      ['image', image],
    ])('%s() refuses db.indexFilename on a column type that cannot hold the index', (_, field) => {
      const contractWith = (nativeType: string) => () =>
        field({ storage: 'docs', db: { indexFilename: true, nativeType } }).getContractField?.(
          'doc',
          'Post',
          CONFIG,
        )

      expect(contractWith('Json')).toThrow('db.indexFilename needs a jsonb column')
      expect(contractWith('JsonB')).not.toThrow()
    })

    it('image() describes one nullable jsonb column under the field key', () => {
      expect(image({ storage: 'images' }).getContractField?.('image', 'Post', CONFIG)).toEqual({
        kind: 'column',
        name: 'image',
        type: { pack: 'pg', type: 'jsonb' },
        nullable: true,
      })
    })

    it('file() carries the db overrides its config documents', () => {
      const field = file({
        storage: 'documents',
        db: { map: 'doc_blob', isNullable: false, nativeType: 'Json' },
      })
      expect(field.getContractField?.('doc', 'Post', CONFIG)).toEqual({
        kind: 'column',
        name: 'doc',
        type: { pack: 'pg', type: 'jsonb' },
        nativeType: 'Json',
        map: 'doc_blob',
        nullable: false,
      })
    })

    it('image() refuses transformations in multi-column mode', () => {
      expect(() =>
        image({
          storage: 'images',
          db: { columns: 'keystone' },
          transformations: { thumb: { width: 100 } },
        }),
      ).toThrow(/image\(\) sets both db\.columns .* and transformations/)
      expect(() =>
        image({
          storage: 'images',
          db: { columns: { mode: 'keystone', map: { url: 'img_url' } } },
          transformations: { thumb: { width: 100 } },
        }),
      ).toThrow(/transformations/)
      expect(() =>
        image({ storage: 'images', db: { columns: 'keystone' }, transformations: {} }),
      ).not.toThrow()
      expect(() => image({ storage: 'images', db: { columns: 'keystone' } })).not.toThrow()
      expect(() =>
        image({ storage: 'images', transformations: { thumb: { width: 100 } } }),
      ).not.toThrow()
    })

    it('image() in keystone mode describes its seven physical columns instead', () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const descriptor = field.getContractField?.('image', 'Post', CONFIG)
      expect(descriptor).toEqual({
        kind: 'columns',
        columns: [
          { name: 'image_url', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'image_width', type: { pack: 'pg', type: 'int' }, nullable: true },
          { name: 'image_height', type: { pack: 'pg', type: 'int' }, nullable: true },
          { name: 'image_filesize', type: { pack: 'pg', type: 'int' }, nullable: true },
          { name: 'image_contentType', type: { pack: 'pg', type: 'text' }, nullable: true },
          {
            name: 'image_contentDisposition',
            type: { pack: 'pg', type: 'text' },
            nullable: true,
          },
          { name: 'image_pathname', type: { pack: 'pg', type: 'text' }, nullable: true },
        ],
      })
    })

    it('file() in keystone mode describes exactly the parts it opted into, renames included', () => {
      const field = file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', map: { url: 'doc_href' } } },
      })
      const descriptor = field.getContractField?.('doc', 'Post', CONFIG)
      expect(descriptor).toEqual({
        kind: 'columns',
        columns: [
          { name: 'doc_filename', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'doc_filesize', type: { pack: 'pg', type: 'int' }, nullable: true },
          { name: 'doc_href', type: { pack: 'pg', type: 'text' }, nullable: true },
        ],
      })
    })

    it('declares its TypeScript face on the field, in both backings', () => {
      for (const field of [
        image({ storage: 'images' }),
        image({ storage: 'images', db: { columns: 'keystone' } }),
      ]) {
        expect(field.outputType).toBe("import('@opensaas/stack-storage').ImageMetadata | null")
        expect(field.inputType).toBe(
          "File | import('@opensaas/stack-storage').ImageMetadata | null",
        )
      }
      expect(file({ storage: 'documents' }).outputType).toBe(
        "import('@opensaas/stack-storage').FileMetadata | null",
      )
      expect(file({ storage: 'documents' }).inputType).toBe(
        "File | import('@opensaas/stack-storage').FileMetadata | null",
      )
    })

    it('the described columns are the ones the read path strips and the write path fills', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const descriptor = field.getContractField?.('doc', 'Post', CONFIG)
      const described = descriptor && 'columns' in descriptor ? descriptor.columns : []
      expect(described.map((column) => column.name)).toEqual(field.getColumnNames?.('doc'))
      expect(Object.keys(field.splitColumns?.('doc', null) ?? {})).toEqual(
        field.getColumnNames?.('doc'),
      )
    })

    it.each([
      ['all five parts', FILE_COLUMN_PARTS],
      ['a custom subset', ['url', 'contentType'] as const],
      ['a single part', ['url'] as const],
    ])('file() describes exactly the opted-in parts: %s', (_label, parts) => {
      const field = file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', parts } },
      })
      const descriptor = field.getContractField?.('doc', 'Post', CONFIG)
      const described = descriptor && 'columns' in descriptor ? descriptor.columns : []

      expect(described.map((column) => column.name)).toEqual(parts.map((part) => `doc_${part}`))
      expect(described.map((column) => column.name)).toEqual(field.getColumnNames?.('doc'))
      expect(Object.keys(field.splitColumns?.('doc', null) ?? {})).toEqual(
        field.getColumnNames?.('doc'),
      )
    })

    it('file() types an opted-in subset the same way the default set does', () => {
      const field = file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', parts: FILE_COLUMN_PARTS } },
      })
      expect(field.getContractField?.('doc', 'Post', CONFIG)).toEqual({
        kind: 'columns',
        columns: [
          { name: 'doc_filename', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'doc_filesize', type: { pack: 'pg', type: 'int' }, nullable: true },
          { name: 'doc_url', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'doc_pathname', type: { pack: 'pg', type: 'text' }, nullable: true },
          { name: 'doc_contentType', type: { pack: 'pg', type: 'text' }, nullable: true },
        ],
      })
    })

    it('file() applies per-part @map overrides on an opted-in subset', () => {
      const field = file({
        storage: 'documents',
        db: {
          columns: {
            mode: 'keystone',
            parts: ['url', 'pathname', 'contentType'],
            map: { url: 'doc_href', contentType: 'doc_mime' },
          },
        },
      })
      const descriptor = field.getContractField?.('doc', 'Post', CONFIG)
      const described = descriptor && 'columns' in descriptor ? descriptor.columns : []

      expect(described.map((column) => column.name)).toEqual([
        'doc_href',
        'doc_pathname',
        'doc_mime',
      ])
      expect(described.map((column) => column.name)).toEqual(field.getColumnNames?.('doc'))
      expect(described.map((column) => column.name)).not.toContain('doc_filename')
    })
  })

  describe('multi-column emission', () => {
    it('image() in keystone mode describes seven nullable columns', () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const descriptor = field.getContractField?.('image', 'Post', CONFIG)
      const columns = descriptor && 'columns' in descriptor ? descriptor.columns : []

      expect(columns).toHaveLength(7)
      expect(columns.every((c) => c.nullable)).toBe(true)
      expect(columns.map((c) => c.name)).toEqual([
        'image_url',
        'image_width',
        'image_height',
        'image_filesize',
        'image_contentType',
        'image_contentDisposition',
        'image_pathname',
      ])
      expect(field.getColumnNames?.('image')).toHaveLength(7)
    })

    it('file() in keystone mode describes three nullable columns', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const descriptor = field.getContractField?.('doc', 'Post', CONFIG)
      const columns = descriptor && 'columns' in descriptor ? descriptor.columns : []

      expect(columns).toHaveLength(3)
      expect(columns.every((c) => c.nullable)).toBe(true)
      expect(columns.map((c) => c.name)).toEqual(['doc_filename', 'doc_filesize', 'doc_url'])
      const byName = Object.fromEntries(columns.map((c) => [c.name, c.type]))
      expect(byName.doc_filesize).toEqual({ pack: 'pg', type: 'int' })
      expect(byName.doc_filename).toEqual({ pack: 'pg', type: 'text' })
      expect(byName.doc_url).toEqual({ pack: 'pg', type: 'text' })
      expect(field.getColumnNames?.('doc')).toEqual(['doc_filename', 'doc_filesize', 'doc_url'])
    })

    it('file() per-part column names are configurable', () => {
      const field = file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', map: { url: 'doc_href' } } },
      })
      const names = field.getColumnNames?.('doc')
      expect(names).toContain('doc_href')
      expect(names).toContain('doc_filename')
      expect(names).not.toContain('doc_url')
    })

    it('per-part column names are configurable', () => {
      const field = image({
        storage: 'images',
        db: { columns: { mode: 'keystone', map: { url: 'image_link', pathname: 'image_key' } } },
      })
      const names = field.getColumnNames?.('image')
      expect(names).toContain('image_link')
      expect(names).toContain('image_key')
      expect(names).toContain('image_width')
    })
  })

  describe('assemble (read) and split (write)', () => {
    it('image() assembles its columns and a url-only row yields a valid value', () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const full = field.assembleColumns?.('image', {
        image_url: '/u/a.jpg',
        image_width: 100,
        image_height: 50,
        image_filesize: 1024,
        image_contentType: 'image/jpeg',
        image_pathname: 'a.jpg',
      }) as ImageMetadata
      expect(full.url).toBe('/u/a.jpg')
      expect(full.width).toBe(100)
      expect(full.storageProvider).toBe('images')

      const partial = field.assembleColumns?.('image', {
        image_url: '/u/only.jpg',
      }) as ImageMetadata
      expect(partial.url).toBe('/u/only.jpg')
      expect(partial.width).toBe(0)
    })

    it('image() split writes back into the per-part columns', () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const meta: ImageMetadata = {
        filename: 'a.jpg',
        originalFilename: 'a.jpg',
        url: '/u/a.jpg',
        mimeType: 'image/jpeg',
        size: 1024,
        width: 100,
        height: 50,
        uploadedAt: '',
        storageProvider: 'images',
      }
      const columns = field.splitColumns?.('image', meta)
      expect(columns).toMatchObject({
        image_url: '/u/a.jpg',
        image_width: 100,
        image_height: 50,
        image_filesize: 1024,
        image_contentType: 'image/jpeg',
        image_pathname: 'a.jpg',
      })
    })

    it('file() assembles a fully-populated row into FileMetadata', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const meta = field.assembleColumns?.('doc', {
        doc_filename: 'report.pdf',
        doc_filesize: 4096,
        doc_url: 'https://cdn/report.pdf',
      }) as FileMetadata
      expect(meta.url).toBe('https://cdn/report.pdf')
      expect(meta.filename).toBe('report.pdf')
      expect(meta.size).toBe(4096)
      expect(meta.storageProvider).toBe('documents')
    })

    it('file() assembles a partial row (only doc_url) into a valid value', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const meta = field.assembleColumns?.('doc', {
        doc_url: 'https://cdn/only.pdf',
      }) as FileMetadata
      expect(meta.url).toBe('https://cdn/only.pdf')
      expect(meta.filename).toBe('https://cdn/only.pdf')
      expect(meta.size).toBe(0)
    })

    it('file() assembles an empty (all-NULL) row to null', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      expect(
        field.assembleColumns?.('doc', { doc_url: null, doc_filename: null, doc_filesize: null }),
      ).toBeNull()
    })

    it('file() split writes back into the per-part columns', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const meta: FileMetadata = {
        filename: 'report.pdf',
        originalFilename: 'report.pdf',
        url: 'https://cdn/report.pdf',
        mimeType: 'application/pdf',
        size: 4096,
        uploadedAt: '',
        storageProvider: 'documents',
      }
      expect(field.splitColumns?.('doc', meta)).toEqual({
        doc_filename: 'report.pdf',
        doc_filesize: 4096,
        doc_url: 'https://cdn/report.pdf',
      })
    })

    it('file() round-trips a row through assemble → split with custom @map names', () => {
      const field = file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', map: { url: 'doc_href' } } },
      })
      const row = { doc_filename: 'a.bin', doc_filesize: 12, doc_href: 'https://cdn/a.bin' }
      const meta = field.assembleColumns?.('doc', row)
      expect((meta as FileMetadata).url).toBe('https://cdn/a.bin')
      expect(field.splitColumns?.('doc', meta)).toEqual(row)
    })

    it('file() split of null clears all columns', () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      expect(field.splitColumns?.('doc', null)).toEqual({
        doc_filename: null,
        doc_filesize: null,
        doc_url: null,
      })
    })
  })

  describe('field-level write access is preserved alongside the column split', () => {
    it('image() in multi-column mode carries user access AND splitColumns together', () => {
      const denyUpdate = () => false
      const field = image({
        storage: 'images',
        db: { columns: 'keystone' },
        access: { update: denyUpdate },
      })
      expect(field.access?.update).toBe(denyUpdate)
      expect(typeof field.splitColumns).toBe('function')
    })

    it('file() in multi-column mode carries user access AND splitColumns together', () => {
      const denyCreate = () => false
      const field = file({
        storage: 'documents',
        db: { columns: 'keystone' },
        access: { create: denyCreate },
      })
      expect(field.access?.create).toBe(denyCreate)
      expect(typeof field.splitColumns).toBe('function')
    })

    it('single-column image() still carries access and has no splitColumns', () => {
      const denyUpdate = () => false
      const field = image({ storage: 'images', access: { update: denyUpdate } })
      expect(field.access?.update).toBe(denyUpdate)
      expect(field.splitColumns).toBeUndefined()
    })
  })

  describe('no-re-upload guarantee', () => {
    it('image() does NOT upload when given an existing ImageMetadata (single-Json mode)', async () => {
      const field = image({ storage: 'images' })
      const { context, uploadImage } = makeContext()
      const existing: ImageMetadata = {
        filename: 'a.jpg',
        originalFilename: 'a.jpg',
        url: '/u/a.jpg',
        mimeType: 'image/jpeg',
        size: 1,
        width: 1,
        height: 1,
        uploadedAt: '',
        storageProvider: 'images',
      }
      const result = await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'image',
        operation: 'update',
        inputData: { image: existing },
        item: { image: existing },
        resolvedData: { image: existing },
        context,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      expect(uploadImage).not.toHaveBeenCalled()
      expect(result).toBe(existing)
    })

    it('image() does NOT upload when given an existing ImageMetadata on a sudo create (multi-column mode)', async () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const { context, uploadImage } = makeContext()
      const existing: ImageMetadata = {
        filename: 'a.jpg',
        originalFilename: 'a.jpg',
        url: '/u/a.jpg',
        mimeType: 'image/jpeg',
        size: 1,
        width: 1,
        height: 1,
        uploadedAt: '',
        storageProvider: 'images',
      }
      const result = await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'image',
        operation: 'create',
        inputData: { image: existing },
        item: undefined,
        resolvedData: { image: existing },
        context: { ...context, _isSudo: true },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      expect(uploadImage).not.toHaveBeenCalled()
      expect(result).toBe(existing)
    })

    it('image() DOES upload when given a File-like input', async () => {
      const field = image({ storage: 'images', db: { columns: 'keystone' } })
      const { context, uploadImage } = makeContext()
      const result = await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'image',
        operation: 'create',
        inputData: { image: fakeFile() },
        item: undefined,
        resolvedData: { image: fakeFile() },
        context,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      expect(uploadImage).toHaveBeenCalledTimes(1)
      expect((result as ImageMetadata).url).toBe('/uploads/new.png')
    })

    it('file() does NOT upload existing metadata but DOES upload a File-like input', async () => {
      const field = file({ storage: 'documents', db: { columns: 'keystone' } })
      const { context, uploadFile } = makeContext()
      const existing: FileMetadata = {
        filename: 'd.pdf',
        originalFilename: 'd.pdf',
        url: '/u/d.pdf',
        mimeType: 'application/octet-stream',
        size: 1,
        uploadedAt: '',
        storageProvider: 'documents',
      }
      const item = field.splitColumns?.('doc', existing) as Record<string, unknown>
      const kept = await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'doc',
        operation: 'update',
        inputData: { doc: existing },
        item,
        resolvedData: { doc: existing },
        context,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      expect(uploadFile).not.toHaveBeenCalled()
      expect(kept).toBe(existing)

      await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'doc',
        operation: 'create',
        inputData: { doc: fakeFile() },
        item: undefined,
        resolvedData: { doc: fakeFile() },
        context,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)
      expect(uploadFile).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['name', { type: 'image/png', size: 3, arrayBuffer: async () => new ArrayBuffer(3) }],
      ['type', { name: 'photo.png', size: 3, arrayBuffer: async () => new ArrayBuffer(3) }],
      [
        'size',
        { name: 'photo.png', type: 'image/png', arrayBuffer: async () => new ArrayBuffer(3) },
      ],
      ['arrayBuffer', { name: 'photo.png', type: 'image/png', size: 3 }],
    ])('file() does not upload a value missing %s', async (_member, partial) => {
      const { context, uploadFile } = makeContext()
      const field = file({ storage: 'local', db: { columns: 'keystone' } })

      await field.hooks?.resolveInput?.({
        listKey: 'Post',
        fieldKey: 'doc',
        operation: 'create',
        inputData: { doc: partial },
        item: undefined,
        resolvedData: { doc: partial },
        context,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
      } as any)

      expect(uploadFile).not.toHaveBeenCalled()
    })
  })
})

describe('the field-builder contract (#2481)', () => {
  it.each([
    ['image()', image({ storage: 'images', db: { columns: 'keystone' } })],
    ['file()', file({ storage: 'documents', db: { columns: 'keystone' } })],
    [
      'file() with every part',
      file({
        storage: 'documents',
        db: { columns: { mode: 'keystone', parts: FILE_COLUMN_PARTS } },
      }),
    ],
  ])('%s in multi-column mode supplies every member a multi-column field owes', (_name, field) => {
    expect(field.getContractField?.('asset', 'Post', CONFIG).kind).toBe('columns')
    expect(field.assembleColumns).toBeTypeOf('function')
    expect(validateFieldConfig(field, 'asset', 'Post', CONFIG)).toEqual([])
  })
})
