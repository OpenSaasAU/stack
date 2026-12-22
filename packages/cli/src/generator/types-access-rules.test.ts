import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { checkbox, relationship, text, virtual } from '@opensaas/stack-core/fields'
import { emitTypeFixture, type TypeFixture } from '../../tests/emit-type-fixture.js'

const source: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    User: {
      fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) },
    },
    Post: {
      fields: {
        title: text(),
        published: checkbox(),
        author: relationship({ ref: 'User.posts' }),
        shout: virtual({ type: 'string', hooks: { resolveOutput: () => '!' } }),
      },
    },
  },
}

const PRELUDE = `
import type { Lists } from './.opensaas/lists.ts'
import { list } from '@opensaas/stack-core'
import type { AccessControl } from '@opensaas/stack-core'
`

describe('access rules on a typed list', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    fixture = await emitTypeFixture('access-rules', source)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('accepts OR, AND, NOT and a declared relation', { timeout: 300_000 }, () => {
    const output = fixture.check(`${PRELUDE}
const shared: AccessControl = () => ({ OR: [{ published: { equals: true } }] })

export const Post = list<Lists.Post.TypeInfo>({
  fields: {},
  access: {
    operation: {
      query: ({ session }) => {
        const published = { published: { equals: true } }
        if (!session) return published
        return { OR: [published, { authorId: { equals: session.userId } }] }
      },
      update: async ({ session }) => ({
        AND: [
          { author: { is: { id: { equals: session?.userId } } } },
          { NOT: { published: { equals: true } } },
          { NOT: [{ OR: [{ title: { equals: 'a' } }, { authorId: null }] }] },
        ],
      }),
      delete: shared,
    },
  },
})

export const User = list<Lists.User.TypeInfo>({
  fields: {},
  access: () => ({ AND: { posts: { some: { published: { equals: true } } } } }),
})
`)

    expect(output).toBe('')
  })

  it("types a create rule's inputData from the list", { timeout: 300_000 }, () => {
    const output = fixture.check(`${PRELUDE}
export const Post = list<Lists.Post.TypeInfo>({
  fields: {},
  access: {
    operation: {
      create: ({ session, inputData }) => {
        const authorId: string | null | undefined = inputData.authorId
        return session !== null && authorId === session.userId
      },
    },
  },
})

export const Misspelt = list<Lists.Post.TypeInfo>({
  fields: {},
  access: {
    operation: {
      // @ts-expect-error a misspelt column
      create: ({ session, inputData }) => inputData.autorId === session?.userId,
    },
  },
})
`)

    expect(output).toBe('')
  })

  it('refuses a name the list cannot filter on, at any depth', { timeout: 300_000 }, () => {
    const output = fixture.check(`${PRELUDE}
export const Misspelt = list<Lists.Post.TypeInfo>({
  fields: {},
  access: {
    operation: {
      // @ts-expect-error a misspelt column
      query: () => ({ publishd: { equals: true } }),
      // @ts-expect-error a misspelt column inside OR
      update: () => ({ OR: [{ publishd: { equals: true } }] }),
      // @ts-expect-error a misspelt relation inside AND and NOT
      delete: () => ({ AND: [{ NOT: { autor: { is: { id: { equals: 'a' } } } } }] }),
    },
  },
})

export const Computed = list<Lists.Post.TypeInfo>({
  fields: {},
  access: {
    operation: {
      // @ts-expect-error a computed field has no column to filter on
      query: () => ({ shout: { equals: '!' } }),
      // @ts-expect-error OR takes a list of filters
      update: () => ({ OR: { published: { equals: true } } }),
    },
  },
})
`)

    expect(output).toBe('')
  })
})
