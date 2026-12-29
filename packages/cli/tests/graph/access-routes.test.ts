import { connect } from 'node:net'
import { config, list, withRoutes } from '@opensaas/stack-core'
import type { AccessControl, OpenSaasConfig } from '@opensaas/stack-core'
import { relationship, text } from '@opensaas/stack-core/fields'
import { describe, expect, test } from 'vitest'
import { reportAccess } from '../../src/graph/access.js'
import type { AccessPerson } from '../../src/graph/access-people.js'

const EDITOR: AccessPerson = {
  name: 'Editor',
  description: 'Writes posts',
  session: { userId: '<me>', role: 'editor', teams: ['<team>'] },
}

async function library(rules: Record<string, AccessControl>): Promise<OpenSaasConfig> {
  const access = (name: string) => ({ operation: { query: rules[name] ?? (() => true) } })
  return config({
    db: { provider: 'postgresql' },
    lists: {
      User: list({
        fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) },
        access: access('User'),
      }),
      Post: list({
        fields: {
          title: text(),
          status: text(),
          author: relationship({ ref: 'User.posts' }),
          comments: relationship({ ref: 'Comment.post', many: true }),
          tags: relationship({ ref: 'PostTag.post', many: true }),
        },
        access: access('Post'),
      }),
      Comment: list({
        fields: { body: text(), post: relationship({ ref: 'Post.comments' }) },
        access: access('Comment'),
      }),
      PostTag: list({
        fields: {
          post: relationship({ ref: 'Post.tags' }),
          tag: relationship({ ref: 'Tag.posts' }),
        },
        access: access('PostTag'),
      }),
      Tag: list({
        fields: { label: text(), posts: relationship({ ref: 'PostTag.tag', many: true }) },
        access: access('Tag'),
      }),
      Report: list({
        fields: { reason: text(), comment: relationship({ ref: 'Comment' }) },
        access: access('Report'),
      }),
    },
  })
}

async function routesTo(name: string, rule: AccessControl): Promise<unknown> {
  const { answers } = await reportAccess(await library({ [name]: rule }), [EDITOR])
  const row = answers.find(({ list, operation }) => list === name && operation === 'query')
  return row?.routes?.map(({ steps }) =>
    steps.map(({ list, through }) => (through ? `${list} (${through})` : list)).join(' > '),
  )
}

const mine = { authorId: { equals: '<me>' } }

describe('the routes of a filter', () => {
  test('start at the list whose column holds a value from the session', async () => {
    expect(await routesTo('Post', () => mine)).toEqual(['Post'])
    expect(await routesTo('Post', () => ({ title: '<me>' }))).toEqual(['Post'])
    expect(await routesTo('Post', () => ({ title: { in: ['<other>', '<team>'] } }))).toEqual([
      'Post',
    ])
  })

  test('go through every relation between that list and the one being read', async () => {
    expect(await routesTo('Comment', () => ({ post: { some: mine } }))).toEqual([
      'Post > Comment (post)',
    ])
    expect(await routesTo('Tag', () => ({ posts: { some: { post: { some: mine } } } }))).toEqual([
      'Post > PostTag (post) > Tag (posts)',
    ])
    expect(
      await routesTo('Report', () => ({ comment: { some: { post: { some: mine } } } })),
    ).toEqual(['Post > Comment (post) > Report (comment)'])
  })

  test('add no step for a relation compared by its id', async () => {
    expect(
      await routesTo('Post', () => ({ author: { some: { id: { equals: '<me>' } } } })),
    ).toEqual(['Post'])
    expect(await routesTo('User', () => ({ id: { equals: '<me>' } }))).toEqual(['User'])
  })

  test('are one for each way in, once each, in a stable order', async () => {
    const both = [{ post: { some: mine } }, { body: '<me>' }, { AND: [{ post: { some: mine } }] }]
    const found = ['Comment', 'Post > Comment (post)']
    expect(await routesTo('Comment', () => ({ OR: both }))).toEqual(found)
    expect(await routesTo('Comment', () => ({ OR: [...both].reverse() }))).toEqual(found)
  })

  test('are none when the filter names nobody, or only says who is left out', async () => {
    expect(await routesTo('Post', () => ({ status: { equals: 'published' } }))).toEqual([])
    expect(await routesTo('Post', () => ({ NOT: mine }))).toEqual([])
    expect(await routesTo('Post', () => ({ authorId: { not: '<me>' } }))).toEqual([])
    expect(await routesTo('Post', () => ({ comments: { none: { body: '<me>' } } }))).toEqual([])
    expect(await routesTo('Post', () => ({ comments: { every: { body: '<me>' } } }))).toEqual([])
  })

  test('are marked as worked out, and are on no other answer', async () => {
    const app = await library({ Post: () => mine })
    const { answers } = await reportAccess(app, [EDITOR])
    expect(answers.filter((row) => 'routes' in row)).toEqual([
      {
        list: 'Post',
        field: null,
        operation: 'query',
        person: 'Editor',
        answer: 'filter',
        filter: mine,
        routes: [{ steps: [{ list: 'Post' }], declared: false }],
      },
    ])
  })
})

describe('declared routes', () => {
  const unknowable: AccessControl = async ({ context }) => {
    await context.db.Post.first()
    return true
  }
  const VISITOR: AccessPerson = { name: 'Visitor', description: 'Signed out', session: null }

  async function commentAnswers(rule: AccessControl) {
    const { answers } = await reportAccess(await library({ Comment: rule }), [EDITOR, VISITOR])
    return answers
      .filter(({ list, operation }) => list === 'Comment' && operation === 'query')
      .map(({ answer, reason, routes }) => ({ answer, reason, routes }))
  }

  test('are published on an answer that needs data, for the people they name', async () => {
    const declared = withRoutes(unknowable, ({ session }) =>
      session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : [],
    )
    expect(await commentAnswers(declared)).toEqual([
      {
        answer: 'needs data',
        reason: 'reads the database',
        routes: [
          { steps: [{ list: 'Post' }, { list: 'Comment', through: 'post' }], declared: true },
        ],
      },
      { answer: 'needs data', reason: 'reads the database', routes: undefined },
    ])
  })

  test('are not asked for when the rule can be answered', async () => {
    let asked = 0
    const answerable: AccessControl = () => ({ body: '<me>' })
    const declared = withRoutes(answerable, () => {
      asked += 1
      return []
    })
    const [editor] = await commentAnswers(declared)
    expect(editor.routes).toEqual([{ steps: [{ list: 'Comment' }], declared: false }])
    expect(asked).toBe(0)
  })

  test('that name nobody say so', async () => {
    const declared = withRoutes(unknowable, () => [{ body: { equals: 'pinned' } }])
    expect((await commentAnswers(declared)).map(({ routes }) => routes)).toEqual([[], []])
  })

  test('that open a connection stop the report', async () => {
    const declared = withRoutes(unknowable, () => {
      connect({ host: '127.0.0.1', port: 1 }).on('error', () => {})
      return []
    })
    await expect(commentAnswers(declared)).rejects.toThrow(
      'The routes declared for Comment, query, as Editor: opens a connection',
    )
  })

  test.each<[string, () => never[], string]>([
    [
      'throw',
      () => {
        throw new Error('no teams yet')
      },
      'throws Error: no teams yet',
    ],
    ['are not a list', () => Object.create(null), 'must be a list of filters'],
    [
      'hold a filter with no value',
      () => Object.assign([], [{ postId: { equals: undefined } }]),
      'returns a filter with no value at postId.equals',
    ],
  ])('that %s stop the report, naming the rule', async (_what, routes, message) => {
    await expect(commentAnswers(withRoutes(unknowable, routes))).rejects.toThrow(
      `The routes declared for Comment, query, as Editor: ${message}`,
    )
  })
})
