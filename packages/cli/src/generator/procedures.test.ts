import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import ts from 'typescript'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { text } from '@opensaas/stack-core/fields'
import {
  CONSUMER_PRELUDE,
  emitTypeFixture,
  type TypeFixture,
} from '../../tests/emit-type-fixture.js'
import { generateProcedures } from './procedures.js'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql' },
  lists: {
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        body: text(),
      },
    },
  },
}

function importsOf(source: string): Array<{ specifier: string; typeOnly: boolean }> {
  const file = ts.createSourceFile('procedures.ts', source, ts.ScriptTarget.ESNext)
  return file.statements.filter(ts.isImportDeclaration).map((declaration) => ({
    specifier: ts.isStringLiteral(declaration.moduleSpecifier)
      ? declaration.moduleSpecifier.text
      : '',
    typeOnly: declaration.importClause?.isTypeOnly === true,
  }))
}

describe('the generated procedure builder', () => {
  it('reaches neither the config nor the context factory', () => {
    expect(importsOf(generateProcedures())).toEqual([
      { specifier: '@opensaas/stack-core/procedures', typeOnly: false },
      { specifier: './types.ts', typeOnly: true },
    ])
  })

  describe('typed to the app’s own context', () => {
    let fixture: TypeFixture

    beforeAll(async () => {
      fixture = await emitTypeFixture('procedures', config)
    }, 300_000)

    afterAll(() => {
      fixture?.cleanup()
    })

    it(
      'infers input, checks output, db, transactions and declared failures, and omits privileged members',
      { timeout: 300_000 },
      () => {
        const output = fixture.check(`${CONSUMER_PRELUDE}
import * as z from 'zod'
import { procedure } from './.opensaas/procedures.ts'

export const createPost = procedure({
  description: 'Create a post',
  input: z.object({ title: z.string(), count: z.number().optional() }),
  output: z.object({ id: z.string(), title: z.string() }),
  access: (args) => {
    // @ts-expect-error access never receives the input
    void args.input
    return args.session !== null && args.context.session !== null
  },
  expose: ['web'],
  run: async ({ input, context }) => {
    assertType<Exact<typeof input, { title: string; count?: number | undefined }>>()
    // @ts-expect-error the context has no sudo()
    context.sudo()
    // @ts-expect-error the context has no Unsafe surface
    void context.unsafe
    // @ts-expect-error the context cannot switch session
    context.withSession(null)
    // @ts-expect-error the context has no admin action
    void context.serverAction
    // @ts-expect-error the app has no list called Comment
    void context.db.Comment
    const post = await context.db.Post.create({ data: { title: input.title } })
    if (post === null) throw new Error('not created')
    return post
  },
})

export const renamePost = procedure({
  description: 'Rename a post under a row lock',
  input: z.object({ id: z.string(), title: z.string() }),
  output: z.object({ id: z.string() }),
  failures: { NOT_FOUND: 'No such post' },
  access: () => true,
  expose: ['web'],
  run: async ({ input, context, fail }) => {
    // @ts-expect-error a row lock needs a transaction
    context.db.Post.where({ id: { equals: input.id } }).forUpdate()
    // @ts-expect-error GONE is not a declared failure
    fail('GONE')
    return context.transaction(async (tx) => {
      // @ts-expect-error a transaction's context has no sudo()
      tx.sudo()
      // @ts-expect-error a transaction's context has no Unsafe surface
      void tx.unsafe
      // @ts-expect-error a transaction's context cannot switch session
      tx.withSession(null)
      // @ts-expect-error a transaction's context has no admin action
      void tx.serverAction
      // @ts-expect-error the app has no list called Comment
      void tx.db.Comment
      await tx.advisoryLock('posts')
      const held = await tx.db.Post.where({ id: { equals: input.id } })
        .forUpdate()
        .first()
      if (held === null) throw fail('NOT_FOUND')
      const post = await tx.db.Post.update({ where: { id: input.id }, data: { title: input.title } })
      if (post === null) throw fail('NOT_FOUND')
      return { id: post.id }
    })
  },
})

procedure({
  description: 'Declare a reserved failure code',
  input: z.object({}),
  output: z.object({}),
  // @ts-expect-error a reserved code cannot be declared
  failures: { CONFLICT: 'Mine now' },
  access: () => true,
  expose: ['web'],
  run: () => ({}),
})

procedure({
  description: 'Wrong output',
  input: z.object({}),
  output: z.object({ id: z.string() }),
  access: () => true,
  expose: ['mcp'],
  // @ts-expect-error run must return what the output schema accepts
  run: () => ({ id: 1 }),
})

// @ts-expect-error description is required
procedure({ input: z.object({}), output: z.object({}), access: () => true, expose: ['web'], run: () => ({}) })

// @ts-expect-error access is required
procedure({ description: 'x', input: z.object({}), output: z.object({}), expose: ['web'], run: () => ({}) })

procedure({
  description: 'x',
  input: z.object({}),
  output: z.object({}),
  access: () => true,
  // @ts-expect-error exposure may not be empty
  expose: [],
  run: () => ({}),
})

procedure({
  description: 'x',
  input: z.object({}),
  output: z.object({}),
  access: () => true,
  // @ts-expect-error only web and mcp are surfaces
  expose: ['cli'],
  run: () => ({}),
})
`)

        expect(output).toBe('')
      },
    )

    it("types access overrides from the app's own lists", { timeout: 300_000 }, () => {
      const output = fixture.check(`${CONSUMER_PRELUDE}
import * as z from 'zod'
import { procedure } from './.opensaas/procedures.ts'

const shape = {
  description: 'x',
  input: z.object({}),
  output: z.object({}),
  access: () => true,
  expose: ['web' as const] as const,
  run: () => ({}),
}

procedure({
  ...shape,
  accessOverrides: {
    Post: {
      query: ({ session }) => session !== null && { title: { equals: 'a' } },
      create: ({ session, inputData }) => {
        const title: string = inputData.title
        return session !== null && title !== ''
      },
      update: () => ({ OR: [{ body: { equals: 'b' } }] }),
      fields: { body: { read: ({ item }) => item.title === 'a' } },
    },
  },
})

procedure({
  ...shape,
  accessOverrides: {
    // @ts-expect-error the app has no list called Comment
    Comment: { query: () => true },
  },
})

procedure({
  ...shape,
  accessOverrides: {
    Post: {
      // @ts-expect-error a misspelt column in a filter
      query: () => ({ titel: { equals: 'a' } }),
      // @ts-expect-error a misspelt column in the new row
      create: ({ inputData }) => inputData.titel === 'a',
      // @ts-expect-error a misspelt field
      fields: { bdy: { read: () => true } },
    },
  },
})
`)

      expect(output).toBe('')
    })
  })
})
