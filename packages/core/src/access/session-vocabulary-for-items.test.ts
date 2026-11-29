import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import type { Session } from './types.js'
import { engineContextOf, type AnyStackContext } from '../context/engine-context.js'
import { text } from '../fields/index.js'
import { createTestDatabase, type TestDatabase } from '../testing/context.js'
import { createPlanRecorder } from '../testing/plans.js'

const BOOT = 120_000
const MISSING = '01900000-0000-7000-8000-000000000000'
const author: Session = { userId: 'author-1' }

let ownerUpdateRuns = 0

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Doc: {
      fields: {
        ownerId: text(),
        title: text({
          access: {
            update: ({ session, item }) => {
              ownerUpdateRuns += 1
              return item.ownerId === session?.userId
            },
          },
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: ({ session, item }) => (item?.ownerId === session?.userId ? true : false),
        },
      },
    },
  },
}

const recorder = createPlanRecorder()
let database: TestDatabase

beforeAll(async () => {
  database = await createTestDatabase(config, { middleware: [recorder.middleware] })
}, BOOT)

afterAll(async () => {
  await database?.close()
})

async function seed(ownerId: string): Promise<string | number> {
  const created = await database.context(null).sudo().db.Doc.create({ data: { ownerId } })
  const id: unknown = created?.id
  if (typeof id !== 'string' && typeof id !== 'number') throw new Error('No id')
  return id
}

async function forItems(context: AnyStackContext, ids: Array<string | number>) {
  const resolved = await engineContextOf(context)._sessionVocabularyForItems?.('Doc', ids)
  if (!resolved) throw new Error('No vocabulary')
  return resolved
}

describe('the Session vocabulary resolved against many rows', () => {
  test('each row is answered as the single-row form answers it', async () => {
    const mine = await seed('author-1')
    const theirs = await seed('someone-else')
    const context = database.context(author)

    const resolved = await forItems(context, [mine, theirs, MISSING])

    for (const id of [mine, theirs, MISSING]) {
      const single = await engineContextOf(context)._sessionVocabularyForItem?.('Doc', id)
      expect(resolved.get(id)).toEqual(single)
    }
    expect(resolved.get(mine)?.fields.get('title')?.update).toBe('allow')
    expect(resolved.get(theirs)?.fields.get('title')?.update).toBe('deny')
    expect(resolved.get(mine)?.operations.delete).toBe('allow')
    expect(resolved.get(theirs)?.operations.delete).toBe('deny')
  })

  test('reads the stored rows in one query however many rows are asked for', async () => {
    const ids = await Promise.all(Array.from({ length: 8 }, () => seed('author-1')))
    const context = database.context(author)

    recorder.clear()
    await forItems(context, ids.slice(0, 2))
    const forTwo = recorder.plans.length

    recorder.clear()
    await forItems(context, ids)
    expect(recorder.plans.length).toBe(forTwo)
    expect(recorder.plans.filter((plan) => plan.kind === 'select')).toHaveLength(1)
    expect(ownerUpdateRuns).toBeGreaterThan(0)
  })
})
