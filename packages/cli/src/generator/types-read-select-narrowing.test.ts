import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '@opensaas/stack-core'
import { checkbox, integer, relationship, text, virtual } from '@opensaas/stack-core/fields'
import {
  CONSUMER_PRELUDE,
  emitTypeFixture,
  type TypeFixture,
} from '../../tests/emit-type-fixture.js'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    User: {
      fields: {
        name: text({ validation: { isRequired: true } }),
        posts: relationship({ ref: 'Post.author', many: true }),
      },
    },
    Post: {
      fields: {
        title: text({ validation: { isRequired: true } }),
        excerpt: text(),
        body: text(),
        views: integer(),
        published: checkbox({ defaultValue: false }),
        author: relationship({ ref: 'User.posts' }),
        wordCount: virtual({
          type: 'number',
          needs: ['body'],
          hooks: { resolveOutput: ({ item }) => String(item.body ?? '').split(/\s+/).length },
        }),
      },
    },
  },
}

describe('read-path select narrowing over the emitted contract', () => {
  let fixture: TypeFixture

  beforeAll(async () => {
    fixture = await emitTypeFixture('read-select-narrowing', config)
  }, 300_000)

  afterAll(() => {
    fixture?.cleanup()
  })

  it('narrows the terminal to exactly what was selected', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const rows = await context.db.Post.select('title', 'excerpt').all()
  const row = rows[0]

  // Exactly the named keys, plus the list's system fields.
  assertType<Exact<keyof typeof row, 'id' | 'createdAt' | 'updatedAt' | 'title' | 'excerpt'>>()
  assertType<Exact<(typeof row)['title'], string>>()

  // @ts-expect-error \`body\` was not selected, so it is not on the row
  row.body

  // @ts-expect-error \`views\` was not selected either
  row.views

  // \`first()\` narrows the same way, and still admits the silent denial.
  const one = await context.db.Post.select('title').first()
  if (one !== null) {
    assertType<Exact<keyof typeof one, 'id' | 'createdAt' | 'updatedAt' | 'title'>>()
  }
}

void run
`)

    expect(output).toBe('')
  })

  it('excludes the widened-but-stripped columns from the type', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // \`wordCount\` declares \`needs: ['body']\`. The engine reads \`body\`, computes
  // the field and strips \`body\` back out — so it is absent from the type too.
  const rows = await context.db.Post.select('wordCount').all()
  const row = rows[0]

  assertType<Exact<keyof typeof row, 'id' | 'createdAt' | 'updatedAt' | 'wordCount'>>()
  assertType<Exact<(typeof row)['wordCount'], number>>()

  // @ts-expect-error the declared dependency is the engine's, not the caller's
  row.body
}

void run
`)

    expect(output).toBe('')
  })

  it('refuses a key the list does not have, and a relation', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  // @ts-expect-error \`titel\` is not a field of this list
  await context.db.Post.select('titel').all()

  // @ts-expect-error a relation is reached with include(), not select()
  await context.db.Post.select('author').all()

  // @ts-expect-error the same rule inside a refinement
  await context.db.User.include('posts', (posts) => posts.select('autor')).all()
}

void run
`)

    expect(output).toBe('')
  })

  it('composes with include, at every level', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const rows = await context.db.Post.select('title')
    .include('author', (author) => author.select('name'))
    .all()
  const row = rows[0]

  assertType<
    Exact<keyof typeof row, 'id' | 'createdAt' | 'updatedAt' | 'title' | 'author'>
  >()

  const author = row.author
  if (author !== null) {
    assertType<Exact<keyof typeof author, 'id' | 'createdAt' | 'updatedAt' | 'name'>>()
  }

  // An include with no projection of its own keeps the related row whole.
  const whole = await context.db.Post.select('title').include('author').all()
  const wholeAuthor = whole[0].author
  if (wholeAuthor !== null) {
    assertType<Exact<(typeof wholeAuthor)['name'], string>>()
  }
}

void run
`)

    expect(output).toBe('')
  })

  it('keeps what a refinement includes beneath its own select', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const [post] = await context.db.Post.include('author', (author) =>
    author.select('name').include('posts', (posts) =>
      posts.select('title').include('author'),
    ),
  ).all()
  const author = post.author
  if (author !== null) {
    assertType<Exact<keyof typeof author, 'id' | 'createdAt' | 'updatedAt' | 'name' | 'posts'>>()
    assertType<Exact<(typeof author)['posts'][number]['title'], string>>()
    // @ts-expect-error an included to-one is a null check at every depth
    author.posts[0].author.name
  }

  const [counted] = await context.db.Post.include('author', (author) =>
    author.include('posts', (posts) => posts.count()),
  ).all()
  assertType<Exact<NonNullable<typeof counted.author>['posts'], number>>()

  const [bare] = await context.db.Post.include('author').all()
  // @ts-expect-error a relation nothing included may be absent
  bare.author!.posts.length
}

void run
`)

    expect(output).toBe('')
  })

  it('compiles the example the docs publish', { timeout: 300_000 }, () => {
    const output = fixture.check(`${CONSUMER_PRELUDE}
import type { Context } from './.opensaas/types.ts'

declare const context: Context

async function run() {
  const summaries = await context.db.Post.where({ published: { equals: true } })
    .orderBy({ createdAt: 'desc' })
    .select('title', 'excerpt')
    .all()

  // …and the type it yields is the projection, not the whole row.
  assertType<
    Exact<keyof (typeof summaries)[number], 'id' | 'createdAt' | 'updatedAt' | 'title' | 'excerpt'>
  >()
}

void run
`)

    expect(output).toBe('')
  })
})
