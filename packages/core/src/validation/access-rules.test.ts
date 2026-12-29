import { describe, it, expect } from 'vitest'
import { letsUsersUpdateOwnRow, validateAccessRules } from './access-rules.js'
import { list } from '../config/index.js'
import { ownRows } from '../config/owned-by.js'
import { relationship, text, virtual } from '../fields/index.js'
import type { FieldAccess } from '../access/types.js'
import type { ListConfig, OpenSaasConfig, TypeInfo } from '../config/types.js'

type OperationRules = NonNullable<NonNullable<ListConfig<TypeInfo>['access']>['operation']>

const User = list({ fields: { name: text(), email: text() } })

function configWith(lists: OpenSaasConfig['lists']): OpenSaasConfig {
  return { db: { provider: 'postgresql' }, lists }
}

function postWith(operation: OperationRules, author?: FieldAccess): OpenSaasConfig {
  return configWith({
    User,
    Post: list({
      fields: { title: text(), author: relationship({ ref: 'User', access: author }) },
      access: { operation },
    }),
  })
}

const signedIn: OperationRules['create'] = ({ session }) => Boolean(session)

describe('validateAccessRules', () => {
  describe('a relationship the list uses to say whose row it is', () => {
    it('is refused when nothing says who may set it', async () => {
      const refusals = await validateAccessRules(
        postWith({ query: () => true, create: signedIn, update: ownRows('author') }),
      )

      expect(refusals).toEqual([
        expect.objectContaining({ listKey: 'Post', fieldKey: 'author', reason: 'undecided-owner' }),
      ])
      expect(refusals[0].message).toContain("ownedBy: 'author'")
      expect(refusals[0].message).toContain('create and update')
    })

    it.each<[string, OperationRules['update']]>([
      ['a foreign key', ({ session }) => ({ authorId: { equals: session?.userId } })],
      ['a bare foreign key value', ({ session }) => ({ authorId: session?.userId })],
      ['a relation filter', ({ session }) => ({ author: { id: { equals: session?.userId } } })],
      ['an is filter', ({ session }) => ({ author: { is: { id: session?.userId } } })],
      [
        'one branch of an OR',
        ({ session }) => ({ OR: [{ title: 'x' }, { authorId: { equals: session?.userId } }] }),
      ],
      ['an async rule', async ({ session }) => ({ authorId: { equals: session?.userId } })],
      ['a rule that reads the row', ({ session, item }) => item?.authorId === session?.userId],
      [
        'a rule with a wider branch for admins',
        (args) => args.session?.role === 'admin' || ownRows('author')(args),
      ],
    ])('is found through %s', async (_name, update) => {
      const refusals = await validateAccessRules(postWith({ create: signedIn, update }))
      expect(refusals.map((refusal) => refusal.reason)).toEqual(['undecided-owner'])
    })

    it('is refused for update alone when an ordinary user cannot create the row', async () => {
      const refusals = await validateAccessRules(
        postWith({ create: () => false, update: ownRows('author') }),
      )
      expect(refusals[0].message).toContain('no update rule')
    })

    it('is refused when only delete says whose row it is', async () => {
      const refusals = await validateAccessRules(
        postWith({ create: signedIn, update: () => false, delete: ownRows('author') }),
      )
      expect(refusals.map((refusal) => refusal.reason)).toEqual(['undecided-owner'])
      expect(refusals[0].message).toContain('has no create rule')
    })

    it('is accepted for create when the list rule compares the new row with the session', async () => {
      const refusals = await validateAccessRules(
        postWith({
          create: ({ session, inputData }) => inputData.authorId === session?.userId,
          update: ownRows('author'),
        }),
      )
      expect(refusals[0].message).toContain('no update rule')
    })

    it('is refused for create when the list rule reads the new row but not whose it is', async () => {
      const refusals = await validateAccessRules(
        postWith({
          create: ({ inputData }) => inputData.title !== 'forbidden',
          update: ownRows('author'),
        }),
      )
      expect(refusals[0].message).toContain('create and update')
    })

    it('is accepted once ownedBy decides it', async () => {
      const config = configWith({
        User,
        Post: list({
          ownedBy: 'author',
          fields: { title: text(), author: relationship({ ref: 'User' }) },
        }),
      })
      expect(await validateAccessRules(config)).toEqual([])
    })

    it.each<[string, FieldAccess]>([
      ['its own create and update rules', { create: () => true, update: () => true }],
      ['hook-only writes', { write: 'hooks' }],
    ])('is accepted with %s', async (_name, author) => {
      const config = postWith({ create: signedIn, update: ownRows('author') }, author)
      expect(await validateAccessRules(config)).toEqual([])
    })
  })

  it.each<[string, OperationRules]>([
    ['closed to everyone', {}],
    ['open to everyone', { create: () => true, update: () => true, delete: () => true }],
    ['only read by owner', { query: ownRows('author'), create: signedIn }],
    [
      'written only by admins',
      {
        create: ({ session }) => session?.role === 'admin',
        update: ({ session }) => session?.role === 'admin',
      },
    ],
  ])('accepts a list %s', async (_name, operation) => {
    expect(await validateAccessRules(postWith(operation))).toEqual([])
  })

  it.each<[string, OperationRules['update']]>([
    [
      'reads the database',
      async ({ context, session }) => {
        const user = await context.db.User.where({ id: String(session?.userId) }).first()
        return user ? { authorId: { equals: user.id } } : false
      },
    ],
    ['never settles', () => new Promise<boolean>(() => {})],
    [
      'throws',
      () => {
        throw new Error('no session service')
      },
    ],
  ])('leaves alone a rule that %s', async (_name, update) => {
    expect(await validateAccessRules(postWith({ create: signedIn, update }))).toEqual([])
  })

  describe('a field made from one with a read rule', () => {
    const closed = text({ access: { read: () => false } })
    const makes = (needs: Record<string, true | string[]> | string[], access?: FieldAccess) =>
      virtual({ type: 'string', needs, access, hooks: { resolveOutput: () => 'made' } })

    it('is refused when it has no read rule of its own', async () => {
      const refusals = await validateAccessRules(
        configWith({ User: list({ fields: { salary: closed, band: makes(['salary']) } }) }),
      )
      expect(refusals).toEqual([
        expect.objectContaining({
          listKey: 'User',
          fieldKey: 'band',
          reason: 'undecided-computed-read',
        }),
      ])
      expect(refusals[0].message).toContain('User.salary')
    })

    it('is refused when the closed field is on a related list', async () => {
      const refusals = await validateAccessRules(
        configWith({
          User: list({ fields: { salary: closed } }),
          Post: list({
            fields: {
              author: relationship({ ref: 'User' }),
              byline: makes({ author: ['salary'] }),
            },
          }),
        }),
      )
      expect(refusals.map((refusal) => refusal.fieldKey)).toEqual(['byline'])
      expect(refusals[0].message).toContain('User.salary')
    })

    it('is accepted with a read rule, however open', async () => {
      const config = configWith({
        User: list({ fields: { salary: closed, band: makes(['salary'], { read: () => true }) } }),
      })
      expect(await validateAccessRules(config)).toEqual([])
    })

    it('is accepted when nothing it names has a read rule', async () => {
      const config = configWith({
        User: list({ fields: { name: text(), salary: closed, label: makes(['name']) } }),
      })
      expect(await validateAccessRules(config)).toEqual([])
    })
  })
})

describe('letsUsersUpdateOwnRow', () => {
  const userWith = (update?: OperationRules['update']) =>
    list({ fields: { name: text() }, access: { operation: { update } } })

  it.each<[string, OperationRules['update']]>([
    ['open to everyone', () => true],
    ['comparing the row', ({ session, item }) => session?.userId === item?.id],
    ['returning a filter', ({ session }) => ({ id: { equals: session?.userId } })],
  ])('sees through a rule %s', async (_name, update) => {
    expect(await letsUsersUpdateOwnRow(userWith(update))).toBe(true)
  })

  it.each<[string, OperationRules['update']]>([
    ['is missing', undefined],
    ['is for admins', ({ session }) => session?.role === 'admin'],
    [
      'cannot be asked',
      () => {
        throw new Error('no session service')
      },
    ],
  ])('says no when the rule %s', async (_name, update) => {
    expect(await letsUsersUpdateOwnRow(userWith(update))).toBe(false)
  })
})
