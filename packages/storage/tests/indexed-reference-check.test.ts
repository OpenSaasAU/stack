import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import pg from 'pg'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import {
  createTestDatabase,
  type TestDatabase,
  type TestDatabaseOptions,
} from '@opensaas/stack-core/testing'
import { localStorage } from '../src/config/index.js'
import { file, image } from '../src/fields/index.js'
import { createStorageUtils } from '../src/runtime/index.js'

type Middleware = NonNullable<TestDatabaseOptions['middleware']>[number]

const metadata = (name: string) => ({
  filename: name,
  originalFilename: name,
  url: `/uploads/${encodeURIComponent(name)}`,
  mimeType: 'image/png',
  size: 4,
  width: 1,
  height: 1,
  uploadedAt: '2026-01-01T00:00:00.000Z',
  storageProvider: 'files',
})

describe.each([
  ['a JSON column', undefined],
  ['Keystone columns', 'keystone' as const],
])('the shared-file check with db.indexFilename over %s', (_label, columns) => {
  let database: TestDatabase
  let uploadDir: string
  const statements: { sql: string; params: readonly unknown[] }[] = []

  beforeAll(async () => {
    uploadDir = await mkdtemp(join(tmpdir(), 'opensaas-indexed-check-'))
    const recorder: Middleware = {
      name: 'record-statements',
      familyId: 'sql',
      beforeEncode: (plan) => {
        statements.push({ sql: plan.sql, params: [...plan.params] })
      },
    }
    const db = { indexFilename: true, ...(columns && { columns }) }
    const access = { operation: { query: () => true, create: () => true, delete: () => true } }
    const config: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      storage: { files: localStorage({ uploadDir, serveUrl: '/uploads' }) },
      lists: {
        Doc: { fields: { asset: file({ storage: 'files', cleanupOnDelete: true, db }) }, access },
        Photo: {
          fields: { asset: image({ storage: 'files', cleanupOnDelete: true, db }) },
          access,
        },
      },
    }
    database = await createTestDatabase(config, {
      storage: createStorageUtils(config),
      middleware: [recorder],
    })
  }, 120_000)

  afterAll(async () => {
    await database?.close()
    await rm(uploadDir, { recursive: true, force: true })
  })

  async function planOf(statement: { sql: string; params: readonly unknown[] }): Promise<string> {
    const client = new pg.Client({ connectionString: database.url })
    await client.connect()
    try {
      const { rows } = await client.query(`explain ${statement.sql}`, [...statement.params])
      return rows.map((row) => String(row['QUERY PLAN'])).join('\n')
    } finally {
      await client.end()
    }
  }

  async function seedManyRows(list: 'Doc' | 'Photo'): Promise<void> {
    const name = list === 'Doc' ? 'asset_filename' : 'asset_pathname'
    const client = new pg.Client({ connectionString: database.url })
    await client.connect()
    try {
      const stored =
        columns === 'keystone'
          ? { into: `${name}, asset_url`, values: `'f' || i, '/uploads/f' || i` }
          : { into: 'asset', values: `$1::jsonb || jsonb_build_object('filename', 'f' || i)` }
      await client.query(
        `insert into "${list}" (id, ${stored.into})
         select gen_random_uuid(), ${stored.values} from generate_series(1, 20000) as i`,
        columns === 'keystone' ? [] : [metadata('seed.png')],
      )
      await client.query(`analyze "${list}"`)
    } finally {
      await client.end()
    }
  }

  it.each(['Doc', 'Photo'] as const)(
    'answers for %s from the index',
    async (list) => {
      const context = database.context(null).sudo()
      await seedManyRows(list)
      const name = `held "${list}" #é.png`
      const data = { asset: metadata(name) }
      await writeFile(join(uploadDir, name), 'x')
      const first = await context.db[list].create({ data })
      const copy = await context.db[list].create({ data })

      statements.length = 0
      await context.db[list].delete({ where: { id: copy?.id } })
      expect(await readdir(uploadDir)).toEqual([name])
      const check = statements.find(
        ({ sql, params }) =>
          sql.startsWith('SELECT') && params.some((param) => `${param}`.includes('#é')),
      )
      if (check === undefined) throw new Error('no statement looked the filename up')

      await context.db[list].delete({ where: { id: first?.id } })
      expect(await readdir(uploadDir)).toEqual([])

      expect(check.sql).not.toMatch(/\blimit\b/i)
      const plan = await planOf(check)
      expect(plan).toMatch(/Index Cond/)
      expect(plan).not.toMatch(/Seq Scan/)
    },
    60_000,
  )
})
