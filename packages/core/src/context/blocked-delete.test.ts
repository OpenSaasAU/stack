import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import * as derive from '../contract/derive.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, type TestContext } from '../testing/context.js'

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }
const UNNAMED = 'Other records still depend on this one. Delete or reassign them first.'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    TeamMember: {
      fields: {
        name: text(),
        posts: relationship({ ref: 'BlogPost.author', many: true }),
        audits: relationship({ ref: 'Audit.member', many: true }),
      },
      access: { operation: OPEN },
    },
    BlogPost: {
      fields: {
        title: text(),
        author: relationship({ ref: 'TeamMember.posts', db: { onDelete: 'restrict' } }),
      },
      access: { operation: OPEN },
      db: { map: 'blog_posts' },
    },
    Audit: {
      fields: {
        note: text(),
        member: relationship({ ref: 'TeamMember.audits', db: { onDelete: 'noAction' } }),
      },
      access: { operation: { ...OPEN, query: ({ session }) => session?.role === 'auditor' } },
    },
  },
}

describe('deleting a record that others depend on', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(config, { userId: 'u1' })
    vi.spyOn(console, 'error').mockImplementation(() => {})
  }, 120_000)

  afterAll(async () => {
    vi.restoreAllMocks()
    await harness.close()
  })

  afterEach(async () => {
    vi.clearAllMocks()
  })

  async function memberWith(list: 'BlogPost' | 'Audit'): Promise<string> {
    const db = harness.context.sudo().db
    const member = await db.TeamMember.create({ data: { name: 'Ada' } })
    const id = String(member?.id)
    if (list === 'BlogPost') {
      await db.BlogPost.create({ data: { title: 'x', author: { connect: { id } } } })
    } else {
      await db.Audit.create({ data: { note: 'x', member: { connect: { id } } } })
    }
    return id
  }

  const deleting = async (id: string, context = harness.context) =>
    await context.serverAction({ listKey: 'TeamMember', action: 'delete', id })

  test('names the list that still holds records, by its key rather than its table', async () => {
    expect(await deleting(await memberWith('BlogPost'))).toMatchObject({
      success: false,
      error: 'This team member still has records in Blog Post. Delete or reassign them first.',
    })
  })

  test('says only that something depends on it when the session cannot query that list', async () => {
    const response = await deleting(await memberWith('Audit'))

    expect(response).toMatchObject({ success: false, error: UNNAMED })
  })

  test('names the same list for a session that can query it', async () => {
    const auditor = harness.context.withSession({ userId: 'u2', role: 'auditor' })

    expect(await deleting(await memberWith('Audit'), auditor)).toMatchObject({
      error: 'This team member still has records in Audit. Delete or reassign them first.',
    })
  })

  test('derives the contract once however many deletes are blocked', async () => {
    const first = await memberWith('BlogPost')
    const second = await memberWith('BlogPost')
    await deleting(first)
    const derived = vi.spyOn(derive, 'deriveContract')

    expect(await deleting(second)).toMatchObject({ success: false })
    expect(derived).not.toHaveBeenCalled()
  })

  test('gives the reason for a bulk delete of one row', async () => {
    const id = await memberWith('BlogPost')

    expect(
      await harness.context.serverAction({
        listKey: 'TeamMember',
        action: 'bulkDelete',
        ids: [id],
      }),
    ).toEqual({
      deleted: 0,
      total: 1,
      reason: 'This team member still has records in Blog Post. Delete or reassign them first.',
    })
  })

  test('leaves a write that points at a missing record with its own message', async () => {
    const response = await harness.context.sudo().serverAction({
      listKey: 'Audit',
      action: 'create',
      data: { note: 'x', member: { connect: { id: '00000000-0000-7000-8000-000000000000' } } },
    })

    expect(response).toMatchObject({ success: false })
    expect(JSON.stringify(response)).not.toContain('Delete or reassign')
  })
})
