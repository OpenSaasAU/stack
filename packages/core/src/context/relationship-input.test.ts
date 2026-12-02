import { describe, expect, it } from 'vitest'
import type { OpenSaasConfig } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import {
  ConflictingRelationInputError,
  MalformedForeignKeyInputError,
  MalformedRelationInputError,
  NestedRelationInputError,
  NonOwningRelationInputError,
  refuseNestedRelationInput,
} from './relationship-input.js'

const config: OpenSaasConfig = {
  db: { provider: 'postgresql', timestamps: true },
  lists: {
    Category: { fields: { name: text() } },
    Author: { fields: { name: text(), posts: relationship({ ref: 'Post.author', many: true }) } },
    Post: {
      fields: {
        title: text(),
        category: relationship({ ref: 'Category' }),
        author: relationship({ ref: 'Author.posts' }),
      },
    },
  },
}

describe('refuseNestedRelationInput', () => {
  it('refuses a nested write spelling on a declared relationship', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        title: 't',
        category: { create: { name: 'c' } },
      }),
    ).toThrow(NestedRelationInputError)
  })

  it('leaves a non-relation key alone, whatever it carries', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, { title: { create: { name: 'c' } } }),
    ).not.toThrow()
  })

  it('treats an explicitly-undefined nested key as absent', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Post', config, {
        title: 't',
        category: { create: undefined, connect: undefined },
      })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(MalformedRelationInputError)
    const message = (thrown as Error).message
    expect(message).not.toContain('`create`')
  })

  it('refuses a nested write on a synthetic reverse-relation key', () => {
    expect(() =>
      refuseNestedRelationInput('Category', config, {
        name: 'c',
        from_Post_category: { create: { title: 't' } },
      }),
    ).toThrow(NestedRelationInputError)
  })

  it('refuses connect on a synthetic reverse-relation key, which owns no column', () => {
    expect(() =>
      refuseNestedRelationInput('Category', config, {
        from_Post_category: { connect: { id: 'p1' } },
      }),
    ).toThrow(NonOwningRelationInputError)
  })

  it('refuses connect through a to-many inverse field', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Author', config, {
        name: 'a',
        posts: { connect: { id: 'p1' } },
      })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(NonOwningRelationInputError)
    const message = (thrown as Error).message
    expect(message).toContain('"Author"')
    expect(message).toContain('"posts"')
  })

  it('accepts connect on the foreign-key-owning side', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        title: 't',
        author: { connect: { id: 'a1' } },
      }),
    ).not.toThrow()
  })

  it('refuses disconnect permanently, pointing at the null assignment that replaces it', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Post', config, { category: { disconnect: true } })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(NestedRelationInputError)
    const message = (thrown as Error).message
    expect(message).toContain('`disconnect`')
    expect(message).toContain('assigning `null` to "category"')

    expect(() => refuseNestedRelationInput('Post', config, { category: null })).not.toThrow()
  })

  it('points a to-many disconnect at the target list, not at null on the field', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Author', config, { posts: { disconnect: [{ id: 'p1' }] } })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(NestedRelationInputError)
    const message = (thrown as Error).message
    expect(message).toContain('`disconnect`')
    expect(message).toContain('target list')
    expect(message).not.toContain('assigning `null` to "posts"')

    expect(() => refuseNestedRelationInput('Author', config, { posts: null })).toThrow(
      NonOwningRelationInputError,
    )

    expect(() => refuseNestedRelationInput('Post', config, { author: null })).not.toThrow()
  })

  it('points a synthetic back-relation disconnect at the target list too', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Category', config, {
        from_Post_category: { disconnect: [{ id: 'p1' }] },
      })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(NestedRelationInputError)
    const message = (thrown as Error).message
    expect(message).toContain('target list')
    expect(message).not.toContain('assigning `null` to "from_Post_category"')

    expect(() =>
      refuseNestedRelationInput('Category', config, { from_Post_category: null }),
    ).toThrow(NonOwningRelationInputError)

    expect(() => refuseNestedRelationInput('Post', config, { category: null })).not.toThrow()
  })

  it('refuses a relation object that carries no spelling at all', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Post', config, { title: 't', category: {} })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(MalformedRelationInputError)
    expect((thrown as Error).message).toContain('"category"')
  })

  it('refuses a bare column value on a relationship key', () => {
    expect(() => refuseNestedRelationInput('Post', config, { category: 'c1' })).toThrow(
      MalformedRelationInputError,
    )
  })

  it('refuses a connect carrying anything but an id', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, { category: { connect: { name: 'c' } } }),
    ).toThrow(MalformedRelationInputError)
  })

  it('leaves null on a relation key alone', () => {
    expect(() => refuseNestedRelationInput('Post', config, { category: null })).not.toThrow()
  })

  it('reports the nested-write refusal ahead of the shape one', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        category: { connect: { id: 'c1' }, create: { name: 'c' } },
      }),
    ).toThrow(NestedRelationInputError)
  })
})

describe('refuseNestedRelationInput on a foreign-key column', () => {
  it('leaves a row id and a cleared edge alone', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, { title: 't', authorId: 'a1' }),
    ).not.toThrow()
    expect(() => refuseNestedRelationInput('Post', config, { authorId: null })).not.toThrow()
  })

  it('refuses a wrapper on the column, naming the field to write instead', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Post', config, { authorId: { set: 'a1' } })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(MalformedForeignKeyInputError)
    const message = (thrown as Error).message
    expect(message).toContain('"authorId"')
    expect(message).toContain('"author"')
  })

  it('refuses a payload spelling one edge both ways, naming both spellings', () => {
    let thrown: unknown
    try {
      refuseNestedRelationInput('Post', config, {
        title: 't',
        author: { connect: { id: 'a1' } },
        authorId: 'a2',
      })
    } catch (error) {
      thrown = error
    }

    expect(thrown).toBeInstanceOf(ConflictingRelationInputError)
    const message = (thrown as Error).message
    expect(message).toContain('"author"')
    expect(message).toContain('"authorId"')
  })

  it('refuses the pair whichever way round the payload writes it', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        authorId: 'a2',
        author: { connect: { id: 'a1' } },
      }),
    ).toThrow(ConflictingRelationInputError)
  })

  it('refuses the pair even where the two spellings agree', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, { author: null, authorId: null }),
    ).toThrow(ConflictingRelationInputError)
  })

  it('refuses the pair ahead of a malformed shape on either half', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        author: {},
        authorId: { set: 'a1' },
      }),
    ).toThrow(ConflictingRelationInputError)
  })

  it('treats an explicitly-undefined counterpart as absent', () => {
    expect(() =>
      refuseNestedRelationInput('Post', config, { author: undefined, authorId: 'a1' }),
    ).not.toThrow()
    expect(() =>
      refuseNestedRelationInput('Post', config, {
        author: { connect: { id: 'a1' } },
        authorId: undefined,
      }),
    ).not.toThrow()
  })

  it('leaves a column whose name only looks like a foreign key alone', () => {
    expect(() =>
      refuseNestedRelationInput('Author', config, { nameId: { set: 'x' } }),
    ).not.toThrow()
  })

  it('leaves the bare name `Id` alone, which no relationship owns', () => {
    expect(() => refuseNestedRelationInput('Post', config, { Id: { set: 'x' } })).not.toThrow()
  })

  it('throws generate’s own error for a relationship whose target is not declared', () => {
    const broken: OpenSaasConfig = {
      db: { provider: 'postgresql' },
      lists: { Post: { fields: { owner: relationship({ ref: 'Missing' }) } } },
    }
    expect(() => refuseNestedRelationInput('Post', broken, { owner: null })).toThrow(/Missing/)
  })
})
