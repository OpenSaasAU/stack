import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccessContext, OpenSaasConfig } from '@opensaas/stack-core'

vi.mock('@opensaas/stack-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@opensaas/stack-core')>()
  return { ...actual, getRelationshipOptions: vi.fn() }
})

import { getRelationshipOptions } from '@opensaas/stack-core'
import { bigInt, password, relationship, select, text } from '@opensaas/stack-core/fields'
import { createTestContext, type TestContext } from '@opensaas/stack-core/testing'
import { prepareItemForm } from '../../src/lib/prepareItemForm.js'

const mockedGetRelationshipOptions = vi.mocked(getRelationshipOptions)

const BOOT = 120_000

function makeConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql' },
    lists: {
      Event: {
        fields: { occurredAtMs: bigInt() },
        access: { operation: { query: () => true, create: () => true } },
      },
      Author: {
        fields: {
          name: text(),
          posts: relationship({ ref: 'Post.author', many: true }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Tag: {
        fields: { name: text(), posts: relationship({ ref: 'Post.tags' }) },
        access: { operation: { query: () => true, create: () => true } },
      },
      Post: {
        fields: {
          title: text(),
          author: relationship({ ref: 'Author.posts' }),
          tags: relationship({ ref: 'Tag.posts', many: true }),
        },
        access: { operation: { query: () => true, create: () => true } },
      },
      Doc: {
        fields: {
          title: text(),
          secretNote: text({
            access: { read: () => false, create: () => false, update: () => false },
          }),
          clearance: select({
            options: [{ label: 'ClearanceCosmicLabel', value: 'a' }],
            access: { read: () => false, create: () => false, update: () => false },
          }),
          writeOnly: text({
            validation: { isRequired: true },
            access: { read: () => false },
          }),
          hiddenPin: password({
            access: { read: () => false, create: () => false, update: () => false },
          }),
          hiddenReviewer: relationship({
            ref: 'Author',
            access: { read: () => false, create: () => false, update: () => false },
          }),
        },
        access: { operation: { query: () => true, create: () => true, update: () => true } },
      },
      User: {
        fields: { name: text(), profile: relationship({ ref: 'Profile.user' }) },
        access: { operation: { query: () => true, create: () => true } },
      },
      Feedback: {
        fields: { message: text(), author: relationship({ ref: 'Author' }) },
        access: { operation: { query: () => false, create: () => true } },
      },
      Profile: {
        fields: { bio: text(), user: relationship({ ref: 'User.profile' }) },
        access: { operation: { query: () => true, create: () => true } },
      },
    },
  }
}

let harness: TestContext
let context: AccessContext

beforeAll(async () => {
  harness = await createTestContext(makeConfig(), null)
  context = harness.context as unknown as AccessContext
}, BOOT)

afterAll(async () => {
  await harness?.close()
})

beforeEach(() => {
  mockedGetRelationshipOptions.mockReset()
  mockedGetRelationshipOptions.mockResolvedValue([])
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('prepareItemForm', () => {
  it('carries a bigInt field value through the JSON round-trip as a bigint, not a throw', async () => {
    const config = makeConfig()

    const { initialData } = await prepareItemForm(
      context,
      config,
      'Event',
      config.lists.Event,
      { id: '1', occurredAtMs: 9007199254740993n },
      'update',
    )

    expect(initialData.occurredAtMs).toBe(9007199254740993n)
  })

  it('fetches relationship options once per relationship field and shapes the result', async () => {
    mockedGetRelationshipOptions.mockImplementation(async (_context, _config, relatedListKey) => {
      if (relatedListKey === 'Author') {
        return [
          { id: 'a1', label: 'Ada Lovelace' },
          { id: 'a2', label: 'Alan Turing' },
        ]
      }
      if (relatedListKey === 'Tag') return [{ id: 't1', label: 'engineering' }]
      return []
    })

    const config = makeConfig()
    const { relationshipData } = await prepareItemForm(
      context,
      config,
      'Post',
      config.lists.Post,
      {},
      'create',
    )

    expect(relationshipData.author).toEqual([
      { id: 'a1', label: 'Ada Lovelace' },
      { id: 'a2', label: 'Alan Turing' },
    ])
    expect(relationshipData.tags).toEqual([{ id: 't1', label: 'engineering' }])
    expect(mockedGetRelationshipOptions).toHaveBeenCalledWith(context, config, 'Author', {
      labelReadable: true,
      selectedIds: [],
    })
    expect(mockedGetRelationshipOptions).toHaveBeenCalledWith(context, config, 'Tag', {
      labelReadable: true,
      selectedIds: [],
    })
  })

  it('extracts the currently-selected single-relationship id into selectedIds', async () => {
    const config = makeConfig()
    const itemData = { id: 'p1', title: 'Post', author: { id: 'a9', name: 'Currently Selected' } }

    await prepareItemForm(context, config, 'Post', config.lists.Post, itemData, 'update')

    expect(mockedGetRelationshipOptions).toHaveBeenCalledWith(context, config, 'Author', {
      labelReadable: true,
      selectedIds: ['a9'],
    })
  })

  it('extracts every currently-selected id for a many relationship into selectedIds', async () => {
    const config = makeConfig()
    const itemData = {
      id: 'p1',
      title: 'Post',
      tags: [
        { id: 't1', name: 'engineering' },
        { id: 't9', name: 'design' },
      ],
    }

    await prepareItemForm(context, config, 'Post', config.lists.Post, itemData, 'update')

    expect(mockedGetRelationshipOptions).toHaveBeenCalledWith(context, config, 'Tag', {
      labelReadable: true,
      selectedIds: ['t1', 't9'],
    })
  })

  it('fetches relationship options for multiple fields concurrently, not serially', async () => {
    let authorCalled = false
    let tagCalled = false
    let resolveAuthor!: (value: Array<{ id: string; label: string }>) => void
    let resolveTag!: (value: Array<{ id: string; label: string }>) => void

    mockedGetRelationshipOptions.mockImplementation(async (_context, _config, relatedListKey) => {
      if (relatedListKey === 'Author') {
        authorCalled = true
        return new Promise((resolve) => {
          resolveAuthor = resolve
        })
      }
      if (relatedListKey === 'Tag') {
        tagCalled = true
        return new Promise((resolve) => {
          resolveTag = resolve
        })
      }
      return []
    })

    const config = makeConfig()
    const promise = prepareItemForm(context, config, 'Post', config.lists.Post, {}, 'create')

    await vi.waitFor(() => {
      expect(authorCalled).toBe(true)
      expect(tagCalled).toBe(true)
    })

    resolveAuthor([])
    resolveTag([])
    await promise
  })

  it('passes no selectedIds when the relationship is empty (create mode)', async () => {
    const config = makeConfig()

    await prepareItemForm(context, config, 'Post', config.lists.Post, {}, 'create')

    expect(mockedGetRelationshipOptions).toHaveBeenCalledWith(context, config, 'Author', {
      labelReadable: true,
      selectedIds: [],
    })
  })
})

describe('prepareItemForm relationship writability', () => {
  it('marks a to-many read-only and leaves the foreign-key-owning to-one editable', async () => {
    const config = makeConfig()

    const { serializableFields } = await prepareItemForm(
      context,
      config,
      'Post',
      config.lists.Post,
      {},
      'create',
    )

    expect(serializableFields.tags.readOnly).toBe(true)
    expect(serializableFields.tags.readOnlyReason).toEqual(expect.stringContaining('Not editable'))
    expect(serializableFields.author.readOnly).toBeUndefined()
  })

  it('marks only the non-owning end of a one-to-one read-only', async () => {
    const config = makeConfig()

    const { serializableFields: userFields } = await prepareItemForm(
      context,
      config,
      'User',
      config.lists.User,
      {},
      'create',
    )
    const { serializableFields: profileFields } = await prepareItemForm(
      context,
      config,
      'Profile',
      config.lists.Profile,
      {},
      'create',
    )

    expect(userFields.profile.readOnly).toBe(true)
    expect(userFields.profile.readOnlyReason).toEqual(expect.stringContaining('Not editable'))
    expect(profileFields.user.readOnly).toBeUndefined()
  })
})

describe('prepareItemForm unreadable fields', () => {
  const run = async (operation: 'create' | 'update') => {
    const config = makeConfig()
    const prepared = await prepareItemForm(
      context,
      config,
      'Doc',
      config.lists.Doc,
      operation === 'update' ? { id: '1', title: 't', writeOnly: 'x' } : {},
      operation,
    )
    return prepared
  }

  it.each(['create', 'update'] as const)(
    'serialises no name or option label of an always-denied field on %s',
    async (operation) => {
      const { serializableFields, initialData } = await run(operation)
      const wire = JSON.stringify({ serializableFields, initialData })
      expect(wire).not.toContain('secretNote')
      expect(wire).not.toContain('clearance')
      expect(wire).not.toContain('ClearanceCosmicLabel')
    },
  )

  it('keeps a write-only field on edit, marked hidden and not required', async () => {
    const { serializableFields, initialData } = await run('update')
    expect(serializableFields.writeOnly).toBeDefined()
    expect(serializableFields.writeOnly.validation?.isRequired).toBe(false)
    expect(initialData.writeOnly).toEqual({ hiddenFromSession: true })
  })
})

describe('prepareItemForm on a list the session may create but not query', () => {
  it('keeps the options of an editable relationship field on the create form', async () => {
    const options = [{ id: 'a1', label: 'Ada Lovelace' }]
    mockedGetRelationshipOptions.mockResolvedValue(options)
    const config = makeConfig()

    const { serializableFields, relationshipData } = await prepareItemForm(
      context,
      config,
      'Feedback',
      config.lists.Feedback,
      {},
      'create',
    )

    expect(serializableFields.author?.readOnly).toBeUndefined()
    expect(relationshipData.author).toEqual(options)
  })
})

describe('prepareItemForm withheld fields', () => {
  it.each(['create', 'update'] as const)(
    'sends no value-transformed key for a withheld field on %s',
    async (operation) => {
      const config = makeConfig()
      const { serializableFields, initialData } = await prepareItemForm(
        context,
        config,
        'Doc',
        config.lists.Doc,
        operation === 'update' ? { id: '1', title: 't' } : {},
        operation,
      )
      expect(serializableFields).not.toHaveProperty('hiddenPin')
      expect(initialData).not.toHaveProperty('hiddenPin')
    },
  )

  it('sends no foreign-key key of a relationship the session can never read', async () => {
    const config = makeConfig()
    const { initialData } = await prepareItemForm(
      context,
      config,
      'Doc',
      config.lists.Doc,
      { id: '1', title: 't', hiddenReviewerId: null },
      'update',
    )
    expect(JSON.stringify(initialData)).not.toContain('hiddenReviewer')
  })

  it('fetches no relationship options for a withheld relationship field', async () => {
    const config = makeConfig()
    const { relationshipData } = await prepareItemForm(
      context,
      config,
      'Doc',
      config.lists.Doc,
      {},
      'create',
    )
    expect(mockedGetRelationshipOptions).not.toHaveBeenCalled()
    expect(relationshipData).not.toHaveProperty('hiddenReviewer')
  })
})
