import { connect, createServer } from 'node:net'
import { config, elevate, list } from '@opensaas/stack-core'
import type { AccessControl, OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { reportAccess } from '../../src/graph/access.js'
import type { AccessPerson } from '../../src/graph/access-people.js'
import type { AccessReport } from '../../src/graph/access-report.js'

const MEMBER: AccessPerson = {
  name: 'Member',
  description: 'Signed in',
  session: { userId: 'member-1' },
}
const VISITOR: AccessPerson = { name: 'Visitor', description: 'Signed out', session: null }

async function appWith(lists: OpenSaasConfig['lists']): Promise<OpenSaasConfig> {
  return config({ db: { provider: 'postgresql' }, lists })
}

async function queryAnswer(query: AccessControl, person = MEMBER) {
  const app = await appWith({
    Post: list({ fields: { title: text() }, access: { operation: { query } } }),
  })
  const [row] = (await reportAccess(app, [person])).answers
  const { answer, filter, reason } = row
  return {
    answer,
    ...(filter === undefined ? {} : { filter }),
    ...(reason === undefined ? {} : { reason }),
  }
}

function rowsOf(report: AccessReport): string[] {
  return report.answers.map(({ list, field, operation, person, answer, filter, reason }) =>
    [
      `${list}${field === null ? '' : `.${field}`}`,
      operation,
      person,
      filter === undefined ? answer : JSON.stringify(filter),
      ...(reason === undefined ? [] : [reason]),
    ].join(' | '),
  )
}

afterEach(() => {
  vi.useRealTimers()
})

describe('the answer to a list rule', () => {
  test('is yes, no, or the filter the rule returned with its keys sorted', async () => {
    expect(await queryAnswer(() => true)).toEqual({ answer: 'yes' })
    expect(await queryAnswer(({ session }) => session !== null, VISITOR)).toEqual({ answer: 'no' })
    const scoped = await queryAnswer(({ session }) => ({
      status: { equals: 'published' },
      authorId: { equals: session?.userId },
    }))
    expect(JSON.stringify(scoped)).toBe(
      '{"answer":"filter","filter":{"authorId":{"equals":"member-1"},"status":{"equals":"published"}}}',
    )
  })

  test('sees the session on the context too', async () => {
    expect(await queryAnswer(({ context }) => context.session?.userId === 'member-1')).toEqual({
      answer: 'yes',
    })
  })

  test('is "no rule" for an operation the list says nothing about', async () => {
    const app = await appWith({
      Post: list({ fields: { title: text() }, access: { operation: { query: () => true } } }),
    })
    expect(rowsOf(await reportAccess(app, [MEMBER]))).toEqual([
      'Post | query | Member | yes',
      'Post | create | Member | no rule',
      'Post | update | Member | no rule',
      'Post | delete | Member | no rule',
    ])
  })
})

describe('a rule that cannot be answered in general', () => {
  const guarded = (rules: OpenSaasConfig['lists'][string]['access']) =>
    appWith({ Post: list({ fields: { title: text() }, access: rules }) })

  test('is "needs data" when it reads the row, even through optional chaining', async () => {
    const app = await guarded({
      operation: {
        update: ({ session, item }) => session?.userId === item?.authorId,
        delete: ({ session, item }) => session === null || item?.locked === true,
      },
    })
    expect(rowsOf(await reportAccess(app, [MEMBER, VISITOR])).slice(4)).toEqual([
      "Post | update | Member | needs data | reads the row's authorId",
      "Post | update | Visitor | needs data | reads the row's authorId",
      "Post | delete | Member | needs data | reads the row's locked",
      'Post | delete | Visitor | yes',
    ])
  })

  test('is "needs data" when a create rule reads the input', async () => {
    const app = await guarded({
      operation: { create: ({ session, inputData }) => inputData.authorId === session?.userId },
    })
    expect(rowsOf(await reportAccess(app, [MEMBER]))[1]).toBe(
      "Post | create | Member | needs data | reads the input's authorId",
    )
  })

  test('is "needs data" when it reads the database, even if it catches the failure', async () => {
    expect(
      await queryAnswer(async ({ context }) => {
        try {
          return (await context.db.Post.first()) !== null
        } catch {
          return false
        }
      }),
    ).toEqual({ answer: 'needs data', reason: 'reads the database' })
    expect(
      await queryAnswer(async ({ context }) => (await elevate(context).db.Post.first()) !== null),
    ).toEqual({ answer: 'needs data', reason: 'reads the database' })
  })

  test('is "needs data" when it opens a connection of its own, which is never made', async () => {
    let connections = 0
    const server = createServer(() => (connections += 1))
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    const port = typeof address === 'object' && address !== null ? address.port : 0
    const reachable = () =>
      new Promise<boolean>((resolve) => {
        const socket = connect(port, '127.0.0.1', () => {
          socket.destroy()
          resolve(true)
        })
        socket.on('error', () => resolve(false))
      })
    expect(await queryAnswer(reachable)).toEqual({
      answer: 'needs data',
      reason: 'opens a connection',
    })
    expect(connections).toBe(0)
    expect(await reachable()).toBe(true)
    await new Promise((resolve) => server.close(resolve))
  })

  test('is "needs data" when it throws, with the error as the reason', async () => {
    expect(
      await queryAnswer(({ session }) => {
        throw new TypeError(`no team on ${session?.userId}`)
      }),
    ).toEqual({ answer: 'needs data', reason: 'throws TypeError: no team on member-1' })
  })

  test('is "needs data" when it never settles', async () => {
    expect(await queryAnswer(() => new Promise<boolean>(() => {}))).toEqual({
      answer: 'needs data',
      reason: 'does not settle within a second',
    })
  }, 10_000)

  test('is "needs data" when the engine would refuse what it returned', async () => {
    expect(await queryAnswer(({ session }) => ({ teamId: { equals: session?.teamId } }))).toEqual({
      answer: 'needs data',
      reason: 'returns a filter with no value at teamId.equals',
    })
    expect(await queryAnswer(() => ({ title: { equals: () => 'x' } }))).toEqual({
      answer: 'needs data',
      reason: 'returns a filter holding a function',
    })
    expect((await queryAnswer(() => ({}))).reason).toContain('constrains nothing')
    const app = await guarded({ operation: { create: () => ({ published: { equals: true } }) } })
    expect(rowsOf(await reportAccess(app, [MEMBER]))[1]).toContain('needs data | throws Invalid')
  })
})

test('asks one rule at a time, so two never race to load the same module', async () => {
  let running = 0
  let most = 0
  const query: AccessControl = async () => {
    running += 1
    most = Math.max(most, running)
    await new Promise((resolve) => setImmediate(resolve))
    running -= 1
    return true
  }
  const app = await appWith({
    Post: list({ fields: { title: text() }, access: { operation: { query, update: query } } }),
  })
  await reportAccess(app, [MEMBER, VISITOR])
  expect(most).toBe(1)
})

describe('field rules', () => {
  test('are listed after their list, only for the slots a field declares', async () => {
    const app = await appWith({
      Post: list({
        fields: {
          title: text(),
          notes: text({
            access: {
              read: ({ session, item }) => session !== null && item.authorId === session.userId,
              update: () => true,
            },
          }),
          heading: text({
            access: { create: ({ inputData }) => inputData.heading !== 'x' },
          }),
          total: text({ access: { write: 'hooks' } }),
        },
      }),
    })
    expect(rowsOf(await reportAccess(app, [MEMBER, VISITOR])).slice(8)).toEqual([
      "Post.heading | create | Member | needs data | reads the input's heading",
      "Post.heading | create | Visitor | needs data | reads the input's heading",
      "Post.notes | read | Member | needs data | reads the row's authorId",
      'Post.notes | read | Visitor | no',
      'Post.notes | update | Member | yes',
      'Post.notes | update | Visitor | yes',
      'Post.total | create | Member | no',
      'Post.total | create | Visitor | no',
      'Post.total | update | Member | no',
      'Post.total | update | Visitor | no',
    ])
  })
})

test('a field rule answers yes or no only, and null is no', async () => {
  const app = await appWith({
    Post: list({
      fields: {
        a: text({ access: { read: () => JSON.parse('null') } }),
        b: text({ access: { read: () => JSON.parse('{"id":1}') } }),
      },
    }),
  })
  const [nothing, filtered] = rowsOf(await reportAccess(app, [MEMBER])).slice(4)
  expect(nothing).toBe('Post.a | read | Member | no')
  expect(filtered).toContain('needs data | throws InvalidFieldAccessResultError')
})

test('ownedBy is reported as the rules it stands for', async () => {
  const app = await appWith({
    User: list({ fields: { posts: relationship({ ref: 'Post.author', many: true }) } }),
    Post: list({
      ownedBy: 'author',
      fields: { author: relationship({ ref: 'User.posts' }) },
    }),
  })
  const own = '{"authorId":{"equals":"member-1"}}'
  expect(rowsOf(await reportAccess(app, [MEMBER, VISITOR])).slice(0, 12)).toEqual([
    `Post | query | Member | ${own}`,
    'Post | query | Visitor | no',
    'Post | create | Member | yes',
    'Post | create | Visitor | no',
    `Post | update | Member | ${own}`,
    'Post | update | Visitor | no',
    `Post | delete | Member | ${own}`,
    'Post | delete | Visitor | no',
    "Post.author | create | Member | needs data | reads the input's author",
    "Post.author | create | Visitor | needs data | reads the input's author",
    "Post.author | update | Member | needs data | reads the input's author",
    "Post.author | update | Visitor | needs data | reads the input's author",
  ])
})

describe('a rule that depends on the date', () => {
  const HOUR = 60 * 60 * 1000
  const DAY = 24 * HOUR

  function recentPosts() {
    const midnight = new Date()
    midnight.setUTCHours(0, 0, 0, 0)
    const nextMonth = new Date()
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1)
    return {
      createdAt: { gte: new Date(Date.now() - 14 * DAY) },
      seenAt: { gte: new Date(Date.now() - DAY / 2) },
      startsAt: { gte: new Date(midnight.getTime() - 10 * HOUR) },
      publishedAt: { gte: midnight, lt: nextMonth.toISOString() },
      day: { gte: new Date(Date.now() - 7 * DAY).toISOString().slice(0, 10) },
      launchedAt: { gte: new Date('2026-01-31T00:00:00Z') },
    }
  }

  test('gives the same bytes on two days, with moving dates written relative to the run', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-01-31T03:00:00Z'))
    const first = await queryAnswer(recentPosts)
    vi.setSystemTime(new Date('2027-07-04T21:17:42.123Z'))
    const second = await queryAnswer(recentPosts)
    expect(first).toEqual({
      answer: 'filter',
      filter: {
        createdAt: { gte: 'now-14d' },
        day: { gte: 'today-7d' },
        launchedAt: { gte: '2026-01-31T00:00:00.000Z' },
        publishedAt: { gte: 'today', lt: 'now+30d' },
        seenAt: { gte: 'now-12h' },
        startsAt: { gte: 'today-10h' },
      },
    })
    expect(JSON.stringify(second)).toBe(JSON.stringify(first))
  })

  test('is "needs data" when the date decides the answer or its shape', async () => {
    const reason = 'gives an answer that changes with the date or between calls'
    const opened = () => new Date() > new Date('2026-06-01T00:00:00Z')
    expect(await queryAnswer(opened)).toEqual({ answer: 'needs data', reason })
    expect(await queryAnswer(() => ({ year: { equals: new Date().getFullYear() } }))).toEqual({
      answer: 'needs data',
      reason,
    })
  })

  test('leaves the real clock in place afterwards', async () => {
    const clock = Date
    await queryAnswer(() => true)
    expect(Date).toBe(clock)
  })
})

test('two apps with different kinds of people need only a list of people each', async () => {
  const shop = await appWith({
    Order: list({
      fields: { total: text() },
      access: {
        operation: {
          query: ({ session }) => session?.role === 'staff' && { open: { equals: true } },
        },
      },
    }),
  })
  const clinic = await appWith({
    Visit: list({
      fields: { notes: text() },
      access: { operation: { query: ({ session }) => session?.actor?.kind === 'human' } },
    }),
  })
  const staff = { name: 'Staff', description: 'Runs the shop', session: { role: 'staff' } }
  const nurse = {
    name: 'Nurse',
    description: 'On the ward',
    session: { userId: 7, actor: { kind: 'human' } },
  }
  const bot = {
    name: 'Bot',
    description: 'An agent',
    session: { userId: 7, actor: { kind: 'agent' } },
  }
  expect(rowsOf(await reportAccess(shop, [staff, VISITOR])).slice(0, 2)).toEqual([
    'Order | query | Staff | {"open":{"equals":true}}',
    'Order | query | Visitor | no',
  ])
  const report = await reportAccess(clinic, [nurse, bot])
  expect(rowsOf(report).slice(0, 2)).toEqual([
    'Visit | query | Nurse | yes',
    'Visit | query | Bot | no',
  ])
  expect(report.people).toEqual([
    { name: 'Nurse', description: 'On the ward' },
    { name: 'Bot', description: 'An agent' },
  ])
})
