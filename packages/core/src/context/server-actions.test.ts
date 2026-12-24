import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import type { AccessControl, AccessControlledDB, Session } from '../access/index.js'
import type { BulkAction, OpenSaasConfig, RowAction, RowActionContext } from '../config/types.js'
import { relationship, text } from '../fields/index.js'
import { createTestContext, ormClientFor, type TestContext } from '../testing/context.js'
import type { StackContext } from '../types/context.js'
import { ValidationError } from '../hooks/index.js'
import { BULK_ACTION_ID_LIMIT, getContext } from './index.js'

const BOOT = 120_000

function createdId(response: unknown): string {
  if (
    typeof response === 'object' &&
    response !== null &&
    'data' in response &&
    typeof response.data === 'object' &&
    response.data !== null &&
    'id' in response.data
  ) {
    return String(response.data.id)
  }
  throw new Error(`Expected a created row, got ${JSON.stringify(response)}`)
}

const OPEN = { query: () => true, create: () => true, update: () => true, delete: () => true }

function schemaConfig(): OpenSaasConfig {
  return {
    db: { provider: 'postgresql', timestamps: true },
    lists: {
      User: {
        fields: {
          name: text(),
          email: text(),
          apiToken: text({ ui: { valueForClientSerialization: () => null } }),
          posts: relationship({ ref: 'Post.author', many: true }),
        },
        access: { operation: OPEN },
      },
      Post: {
        fields: {
          title: text(),
          status: text(),
          author: relationship({ ref: 'User.posts' }),
        },
        access: { operation: OPEN },
      },
      Ticket: {
        fields: { status: text() },
        access: { operation: OPEN },
        db: { idField: 'int autoincrement' },
      },
    },
  }
}

function withBulkAction(overrides?: Partial<BulkAction>): OpenSaasConfig {
  const base = schemaConfig()
  base.lists.Post.ui = {
    listView: {
      bulkActions: [
        {
          key: 'publish',
          label: 'Publish',
          handler: async ({ ids, context }) => {
            let published = 0
            for (const id of ids) {
              const updated = await context.db.Post.update({
                where: { id },
                data: { status: 'published' },
              })
              if (updated) published += 1
            }
            return { message: `Published ${published} of ${ids.length}` }
          },
          ...overrides,
        },
      ],
    },
  }
  return base
}

function withRowAction(overrides?: Partial<RowAction>): OpenSaasConfig {
  const base = schemaConfig()
  base.lists.Post.ui = {
    listView: {
      rowActions: [
        {
          key: 'publish',
          label: 'Publish now',
          isAvailable: ({ item }) => item.status !== 'published',
          handler: async ({ id, context }) => {
            const updated = await context.db.Post.update({
              where: { id },
              data: { status: 'published' },
            })
            return { message: updated ? 'Published' : 'Not published' }
          },
          ...overrides,
        },
      ],
    },
  }
  return base
}

function driverError(message: string, sqlState: string): Error {
  return Object.assign(new Error(message), { kind: 'sql_query', sqlState, constraint: undefined })
}

describe('context.serverAction', () => {
  let harness: TestContext

  beforeAll(async () => {
    harness = await createTestContext(schemaConfig(), { userId: 'u1' })
  }, BOOT)

  afterAll(async () => {
    await harness?.close()
  })

  beforeEach(async () => {
    await harness.truncate()
  })

  function contextAt(
    config: OpenSaasConfig,
    session: Session | null = { userId: 'u1' },
  ): StackContext<AccessControlledDB> {
    const orm = ormClientFor(harness.data, harness.client.orm)
    return getContext(config, orm, session, undefined, false, undefined, undefined, harness.client)
  }

  describe('relationshipOptions', () => {
    test('answers with { options } and never a success key', async () => {
      const created = await harness.context.serverAction({
        listKey: 'User',
        action: 'create',
        data: { name: 'Ada', email: 'ada@x.io' },
      })
      const id = createdId(created)

      const response = await harness.context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'author',
        search: 'Ada',
      })

      expect(response).not.toHaveProperty('success')
      expect(response).toMatchObject({ options: [{ id }], searched: true })
    })

    test('reports searched: false when the label cannot be searched', async () => {
      const config = schemaConfig()
      config.lists.User.fields.name = text({ access: { read: () => false } })
      await harness.context.serverAction({
        listKey: 'User',
        action: 'create',
        data: { name: 'Ada', email: 'ada@x.io' },
      })

      const response = await contextAt(config).serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'author',
        search: 'Grace',
      })

      expect(response).toMatchObject({ options: [{}], searched: false })
    })

    test('reports searched: false when no search was given', async () => {
      const response = await harness.context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'author',
      })

      expect(response).toMatchObject({ options: [], searched: false })
    })

    test('a list the session may not query answers like a field it does not have', async () => {
      const config = schemaConfig()
      config.lists.Post.access = { operation: { ...OPEN, query: () => false } }
      const context = contextAt(config)

      const real = await context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'author',
      })
      const madeUp = await context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'zqNoSuchField',
      })

      expect(real).toEqual({ success: false, error: 'Access denied or operation failed' })
      expect(madeUp).toEqual(real)
    })

    test('a relationship field the session can never read answers like a field it does not have', async () => {
      const config = schemaConfig()
      config.lists.Post.fields.author = relationship({
        ref: 'User.posts',
        access: { read: () => false },
      })
      const context = contextAt(config)

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'author',
      })
      const madeUp = await context.serverAction({
        listKey: 'Post',
        action: 'relationshipOptions',
        field: 'zqNoSuchField',
      })

      expect(denied).toEqual({ success: false, error: 'Access denied or operation failed' })
      expect(madeUp).toEqual(denied)
    })
  })

  describe('a write naming a field', () => {
    function withDeniedMemo(): OpenSaasConfig {
      const config = schemaConfig()
      config.lists.Post.fields.memo = text({
        access: { read: () => false, create: () => false, update: () => false },
      })
      return config
    }

    test('answers a denied field and an unknown one with the same message on create', async () => {
      const context = contextAt(withDeniedMemo())

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', memo: 'm' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', zqMemo: 'm' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot create "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot create "zqMemo": it is not a field this session can write.',
      })
    })

    test('answers a type-invalid denied field like an unknown one, without its validation error', async () => {
      const context = contextAt(withDeniedMemo())

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', memo: 42 },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', zqMemo: 42 },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot create "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot create "zqMemo": it is not a field this session can write.',
      })
    })

    test('answers a denied field like an unknown one when another field fails validation', async () => {
      const context = contextAt(withDeniedMemo())

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 42, memo: 'm' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 42, zqMemo: 'm' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot create "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot create "zqMemo": it is not a field this session can write.',
      })
    })

    test('answers a denied field like an unknown one when a validate hook names it', async () => {
      const config = withDeniedMemo()
      config.lists.Post.hooks = {
        validate: async (args) => {
          if (args.operation === 'delete') return
          if ('memo' in args.inputData || 'zqMemo' in args.inputData) {
            args.addValidationError('memo is not allowed')
          }
        },
      }
      const context = contextAt(config)

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', memo: 'm' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', zqMemo: 'm' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot create "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot create "zqMemo": it is not a field this session can write.',
      })
    })

    test('answers a write-denied foreign key like an unknown key when a field validate fails', async () => {
      const config = schemaConfig()
      config.lists.Post.fields.title = text({
        hooks: {
          validate: (args) => {
            if (args.operation === 'delete') return
            args.addValidationError('title is not allowed')
          },
        },
      })
      config.lists.Post.fields.author = relationship({
        ref: 'User.posts',
        access: { create: () => false },
      })
      const context = contextAt(config)

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', authorId: 'u1' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', zqAuthorId: 'u1' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot create "authorId": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot create "zqAuthorId": it is not a field this session can write.',
      })
    })

    test('answers a field a row-dependent rule denies on update like an unknown one', async () => {
      const config = schemaConfig()
      config.lists.Post.fields.memo = text({
        access: { update: ({ item }) => item?.status !== 'locked' },
      })
      const context = contextAt(config)
      const created = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T', status: 'locked' },
      })
      const id = createdId(created)

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'update',
        id,
        data: { title: 42, memo: 'm' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'update',
        id,
        data: { title: 42, zqMemo: 'm' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot update "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot update "zqMemo": it is not a field this session can write.',
      })
    })

    test('reports a type-invalid denied field under sudo as a validation error', async () => {
      const sudo = contextAt(withDeniedMemo()).sudo()

      await expect(sudo.db.Post.create({ data: { title: 'T', memo: 42 } })).rejects.toMatchObject({
        name: 'ValidationError',
        fieldErrors: { memo: expect.any(String) },
      })
    })

    test('still reports a type-invalid field the session may write', async () => {
      const context = contextAt(schemaConfig())

      const response = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 42 },
      })

      expect(response).toMatchObject({ success: false, fieldErrors: { title: expect.any(String) } })
    })

    test('answers a denied field and an unknown one with the same message on update', async () => {
      const context = contextAt(withDeniedMemo())
      const created = await context.serverAction({
        listKey: 'Post',
        action: 'create',
        data: { title: 'T' },
      })
      const id = createdId(created)

      const denied = await context.serverAction({
        listKey: 'Post',
        action: 'update',
        id,
        data: { memo: 'm' },
      })
      const unknown = await context.serverAction({
        listKey: 'Post',
        action: 'update',
        id,
        data: { memo2: 'm' },
      })

      expect(denied).toEqual({
        success: false,
        error: 'Cannot update "memo": it is not a field this session can write.',
      })
      expect(unknown).toEqual({
        success: false,
        error: 'Cannot update "memo2": it is not a field this session can write.',
      })
    })
  })

  describe('the CRUD actions', () => {
    test('no write response carries a column other than id', async () => {
      const context = harness.context
      const created = await context.serverAction({
        listKey: 'User',
        action: 'create',
        data: { name: 'a', email: 'a@x.io', apiToken: 'sk_live_secret' },
      })
      const id = createdId(created)
      const updated = await context.serverAction({
        listKey: 'User',
        action: 'update',
        id,
        data: { apiToken: 'sk_live_other' },
      })
      const deleted = await context.serverAction({ listKey: 'User', action: 'delete', id })
      for (const response of [created, updated, deleted]) {
        expect(JSON.stringify(response)).not.toContain('sk_live')
        expect(response).toEqual({ success: true, data: { id } })
      }
    })

    test(
      'create, update and delete each round-trip through the secured surface',
      async () => {
        const context = harness.context

        const created = await context.serverAction({
          listKey: 'User',
          action: 'create',
          data: { name: 'John', email: 'john@example.com' },
        })
        expect(created).toEqual({ success: true, data: { id: expect.anything() } })
        const id = createdId(created)

        expect(
          await context.serverAction({
            listKey: 'User',
            action: 'update',
            id,
            data: { name: 'John Updated' },
          }),
        ).toMatchObject({ success: true, data: { id } })

        expect(await context.serverAction({ listKey: 'User', action: 'delete', id })).toMatchObject(
          { success: true },
        )
        expect(await context.db.User.all()).toEqual([])
      },
      BOOT,
    )

    test(
      'an unknown action and an unknown list each answer with a failure, not a throw',
      async () => {
        expect(
          await harness.context.serverAction({
            listKey: 'User',
            action: 'unknown' as unknown as 'create',
            data: {},
          }),
        ).toEqual({ success: false, error: 'Access denied or operation failed' })

        expect(
          await harness.context.serverAction({ listKey: 'Nope', action: 'create', data: {} }),
        ).toEqual({ success: false, error: 'Access denied or operation failed' })
      },
      BOOT,
    )

    test(
      'a denied create is the same generic failure, whichever list it was',
      async () => {
        const denied = schemaConfig()
        denied.lists.User.access = { operation: { ...OPEN, create: () => false } }

        expect(
          await contextAt(denied).serverAction({
            listKey: 'User',
            action: 'create',
            data: { name: 'John' },
          }),
        ).toEqual({ success: false, error: 'Access denied or operation failed' })
      },
      BOOT,
    )
  })

  describe('a refused write from a request with no session', () => {
    const signedInOnly = () => {
      const config = schemaConfig()
      config.lists.User = {
        ...config.lists.User,
        access: {
          operation: {
            query: () => true,
            create: ({ session }) => session !== null,
            update: ({ session }) => session !== null,
          },
        },
      }
      return config
    }
    const create = {
      listKey: 'User',
      action: 'create',
      data: { name: 'a', email: 'a@x.io' },
    } as const

    test('says the request had no session', async () => {
      expect(await contextAt(signedInOnly(), null).serverAction(create)).toEqual({
        success: false,
        error: 'Access denied or operation failed',
        noSession: true,
      })
    })

    test('says nothing about the session when there is one, or when the write succeeds', async () => {
      const update = { listKey: 'User', action: 'update', id: 'missing', data: {} } as const

      expect(await contextAt(signedInOnly()).serverAction(update)).not.toHaveProperty('noSession')
      expect(await contextAt(schemaConfig(), null).serverAction(create)).not.toHaveProperty(
        'noSession',
      )
    })
  })

  describe('error redaction', () => {
    test(
      'a throwing bulk-action hasAccess is redacted',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const context = contextAt(
            withBulkAction({
              hasAccess: () => {
                throw new Error('INTERNAL sk-live-123')
              },
            }),
          )
          const result = await context.serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids: [],
          })
          expect(result).toEqual({ bulkAction: false, error: 'Access denied' })
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    function withHook(throwing: () => never): OpenSaasConfig {
      const config = schemaConfig()
      config.lists.Post.hooks = { beforeOperation: throwing }
      return config
    }

    test(
      'a non-validation error is logged and replaced with a generic message',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const context = contextAt(
            withHook(() => {
              throw new Error('INTERNAL api key sk-live-123')
            }),
          )
          const result = await context.serverAction({
            listKey: 'Post',
            action: 'create',
            data: { title: 'x' },
          })
          expect(result).toEqual({
            success: false,
            error: 'Create on "Post" failed due to an internal error.',
            fieldErrors: undefined,
          })
          expect(JSON.stringify(result)).not.toContain('sk-live-123')
          expect(
            logged.mock.calls
              .flat()
              .some((arg) => arg instanceof Error && /sk-live/.test(arg.message)),
          ).toBe(true)
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'update and delete redact a throwing afterOperation too',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const seeded = await harness.context.db.Post.create({ data: { title: 'x' } })
          if (seeded === null) throw new Error('seed failed')
          const id = String(seeded.id)
          const config = schemaConfig()
          config.lists.Post.hooks = {
            afterOperation: () => {
              throw new Error('INTERNAL api key sk-live-123')
            },
          }
          const context = contextAt(config)
          for (const action of ['update', 'delete'] as const) {
            const result = await context.serverAction(
              action === 'update'
                ? { listKey: 'Post', action, id, data: { title: 'y' } }
                : { listKey: 'Post', action, id },
            )
            expect(result).toMatchObject({ success: false })
            expect(JSON.stringify(result)).not.toContain('sk-live-123')
          }
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'a ValidationError reaches the client verbatim',
      async () => {
        const context = contextAt(
          withHook(() => {
            throw new ValidationError(['Title is taken'])
          }),
        )
        const result = await context.serverAction({
          listKey: 'Post',
          action: 'create',
          data: { title: 'x' },
        })
        expect(result).toMatchObject({ success: false })
        expect(JSON.stringify(result)).toContain('Title is taken')
      },
      BOOT,
    )
  })

  describe('ui.classifyActionError', () => {
    class ClaimConflict extends Error {}

    function classified(
      classify: NonNullable<NonNullable<OpenSaasConfig['ui']>['classifyActionError']>,
      hook: () => never,
    ): OpenSaasConfig {
      const config = schemaConfig()
      config.ui = { classifyActionError: classify }
      config.lists.Post.hooks = { beforeOperation: hook }
      return config
    }

    const create = { listKey: 'Post', action: 'create', data: { title: 'x' } } as const

    test(
      'a mapped hook error resolves with its code and message',
      async () => {
        const result = await contextAt(
          classified(
            (error) =>
              error instanceof ClaimConflict
                ? { code: 'CLAIM_CONFLICT', message: 'Reload and try again.' }
                : undefined,
            () => {
              throw new ClaimConflict('claimed')
            },
          ),
        ).serverAction(create)

        expect(result).toEqual({
          success: false,
          error: 'Reload and try again.',
          code: 'CLAIM_CONFLICT',
        })
      },
      BOOT,
    )

    test(
      'undefined falls through to the default mapping',
      async () => {
        const result = await contextAt(
          classified(
            () => undefined,
            () => {
              throw new ValidationError(['Title is bad'], { title: 'Title is bad' })
            },
          ),
        ).serverAction(create)

        expect(result).toMatchObject({ success: false, fieldErrors: { title: 'Title is bad' } })
        expect(result).not.toHaveProperty('code')
      },
      BOOT,
    )

    test(
      'a throwing classifier is logged and the default mapping applies',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const result = await contextAt(
            classified(
              () => {
                throw new Error('classifier bug')
              },
              () => {
                throw new Error('INTERNAL sk-live-123')
              },
            ),
          ).serverAction(create)

          expect(result).toMatchObject({
            success: false,
            error: 'Create on "Post" failed due to an internal error.',
          })
          expect(result).not.toHaveProperty('code')
          expect(logged).toHaveBeenCalledWith('classifyActionError threw:', expect.any(Error))
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'a bulk action failure carries the code',
      async () => {
        const config = withBulkAction({
          handler: async () => {
            throw new ClaimConflict('claimed')
          },
        })
        config.ui = {
          classifyActionError: (error) =>
            error instanceof ClaimConflict
              ? { code: 'CLAIM_CONFLICT', message: 'Reload.' }
              : undefined,
        }
        const result = await contextAt(config).serverAction({
          listKey: 'Post',
          action: 'bulkAction',
          key: 'publish',
          ids: [],
        })
        expect(result).toEqual({ bulkAction: false, error: 'Reload.', code: 'CLAIM_CONFLICT' })
      },
      BOOT,
    )
  })

  describe('malformed input', () => {
    const call = (props: unknown): Promise<unknown> =>
      Reflect.apply(harness.context.serverAction, undefined, [props])

    test(
      'a non-object props or a missing listKey gets the generic denial',
      async () => {
        for (const props of [null, undefined, 'Post', 42, [], { action: 'bulkDelete' }]) {
          expect(await call(props)).toEqual({ success: false, error: 'Access denied' })
        }
      },
      BOOT,
    )

    test(
      'a bulkDelete whose ids are missing, not an array or not strings deletes nothing',
      async () => {
        await harness.context.db.Post.create({ data: { title: 'kept' } })
        for (const ids of [undefined, 'abc', { 0: 'a' }, [1, 2], ['a', null]]) {
          expect(await call({ listKey: 'Post', action: 'bulkDelete', ids })).toEqual({
            deleted: 0,
            total: 0,
            reason: 'Access denied',
          })
        }
        expect(await harness.context.db.Post.all()).toHaveLength(1)
      },
      BOOT,
    )

    test(
      'a bulkDelete over the id limit deletes nothing',
      async () => {
        const post = await harness.context.db.Post.create({ data: { title: 'kept' } })
        const ids = Array.from({ length: BULK_ACTION_ID_LIMIT + 1 }, () => String(post?.id))
        expect(await call({ listKey: 'Post', action: 'bulkDelete', ids })).toEqual({
          deleted: 0,
          total: 0,
          reason: 'Access denied',
        })
        expect(await harness.context.db.Post.all()).toHaveLength(1)
      },
      BOOT,
    )

    test(
      'a bulkAction handler never sees malformed or oversized ids',
      async () => {
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const context = contextAt(withBulkAction({ handler }))
        const oversized = Array.from({ length: BULK_ACTION_ID_LIMIT + 1 }, (_, i) => String(i))
        for (const ids of [undefined, 'abc', [1], oversized]) {
          expect(
            await Reflect.apply(context.serverAction, undefined, [
              { listKey: 'Post', action: 'bulkAction', key: 'publish', ids },
            ]),
          ).toEqual({ bulkAction: false, error: 'Access denied' })
        }
        expect(handler).not.toHaveBeenCalled()
      },
      BOOT,
    )
  })

  describe('a single-row bulkDelete', () => {
    function withDeleteGuard(): OpenSaasConfig {
      const base = schemaConfig()
      base.lists.Post.hooks = {
        validate: async ({ operation, item, addValidationError }) => {
          if (operation === 'delete' && item?.status === 'published') {
            addValidationError('Cannot delete a published post')
          }
        },
      }
      return base
    }

    test(
      'carries the ValidationError message as a reason',
      async () => {
        const post = await harness.context.db.Post.create({
          data: { title: 'a', status: 'published' },
        })
        const result = await contextAt(withDeleteGuard()).serverAction({
          listKey: 'Post',
          action: 'bulkDelete',
          ids: [String(post?.id)],
        })
        expect(result).toEqual({
          deleted: 0,
          total: 1,
          reason: 'Validation failed: Cannot delete a published post',
        })
        expect(result).not.toHaveProperty('success')
      },
      BOOT,
    )

    test(
      'gives no reason for a denied row or a missing row, identically',
      async () => {
        const post = await harness.context.db.Post.create({ data: { title: 'a' } })
        const config = schemaConfig()
        config.lists.Post.access = { operation: { ...OPEN, delete: () => false } }
        const denied = await contextAt(config).serverAction({
          listKey: 'Post',
          action: 'bulkDelete',
          ids: [String(post?.id)],
        })
        const missing = await contextAt(schemaConfig()).serverAction({
          listKey: 'Post',
          action: 'bulkDelete',
          ids: ['00000000-0000-7000-8000-000000000000'],
        })
        expect(denied).toEqual({ deleted: 0, total: 1 })
        expect(missing).toEqual({ deleted: 0, total: 1 })
      },
      BOOT,
    )

    test(
      'redacts any other error',
      async () => {
        const post = await harness.context.db.Post.create({ data: { title: 'a' } })
        const config = schemaConfig()
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
        config.lists.Post.hooks = {
          beforeOperation: () => {
            throw new Error('secret internal detail')
          },
        }
        const result = await contextAt(config).serverAction({
          listKey: 'Post',
          action: 'bulkDelete',
          ids: [String(post?.id)],
        })
        spy.mockRestore()
        expect(JSON.stringify(result)).not.toContain('secret internal detail')
        expect(result).toMatchObject({ deleted: 0, total: 1, reason: expect.any(String) })
      },
      BOOT,
    )

    test(
      'logs every failing row of a multi-id bulkDelete without exposing a reason',
      async () => {
        const a = await harness.context.db.Post.create({ data: { title: 'a' } })
        const b = await harness.context.db.Post.create({ data: { title: 'b' } })
        const config = schemaConfig()
        const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
        config.lists.Post.hooks = {
          beforeOperation: () => {
            throw new Error('secret internal detail')
          },
        }
        const result = await contextAt(config).serverAction({
          listKey: 'Post',
          action: 'bulkDelete',
          ids: [String(a?.id), String(b?.id)],
        })
        const logged = spy.mock.calls.length
        spy.mockRestore()
        expect(result).toEqual({ deleted: 0, total: 2 })
        expect(logged).toBe(2)
      },
      BOOT,
    )

    test(
      'a multi-id bulkDelete keeps the { deleted, total } shape',
      async () => {
        const a = await harness.context.db.Post.create({
          data: { title: 'a', status: 'published' },
        })
        const b = await harness.context.db.Post.create({ data: { title: 'b' } })
        expect(
          await contextAt(withDeleteGuard()).serverAction({
            listKey: 'Post',
            action: 'bulkDelete',
            ids: [String(a?.id), String(b?.id)],
          }),
        ).toEqual({ deleted: 1, total: 2 })
      },
      BOOT,
    )
  })

  describe('a bulk action', () => {
    async function seedPosts(): Promise<string[]> {
      const first = await harness.context.db.Post.create({ data: { title: 'a' } })
      const second = await harness.context.db.Post.create({ data: { title: 'b' } })
      return [String(first?.id), String(second?.id)]
    }

    test(
      'passes on how many rows the handler says it changed',
      async () => {
        const ids = await seedPosts()

        expect(
          await contextAt(
            withBulkAction({ handler: async () => ({ message: 'None', changed: 0 }) }),
          ).serverAction({ listKey: 'Post', action: 'bulkAction', key: 'publish', ids }),
        ).toEqual({ bulkAction: true, message: 'None', changed: 0 })
      },
      BOOT,
    )

    test(
      'the handler runs over the selected ids through the secured context',
      async () => {
        const ids = await seedPosts()

        expect(
          await contextAt(withBulkAction()).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids,
          }),
        ).toEqual({ bulkAction: true, message: 'Published 2 of 2' })

        expect((await harness.context.db.Post.all()).map((row) => row.status).sort()).toEqual([
          'published',
          'published',
        ])
      },
      BOOT,
    )

    test(
      'a handler that throws part way undoes what it already wrote',
      async () => {
        const ids = await seedPosts()
        const config = withBulkAction({
          handler: async ({ ids: selected, context }) => {
            await context.db.Post.update({
              where: { id: selected[0] },
              data: { status: 'published' },
            })
            throw new Error('mail server down')
          },
        })

        expect(
          await contextAt(config).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids,
          }),
        ).toMatchObject({ bulkAction: false, error: 'Action failed' })
        expect((await harness.context.db.Post.all()).map((row) => row.status ?? null)).toEqual([
          null,
          null,
        ])
      },
      BOOT,
    )

    test(
      'a per-id denial is absorbed into the count and never named',
      async () => {
        const ids = await seedPosts()
        const scoped = withBulkAction()
        scoped.lists.Post.access = {
          operation: { ...OPEN, update: () => ({ title: { equals: 'a' } }) },
        }

        expect(
          await contextAt(scoped).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids,
          }),
        ).toEqual({ bulkAction: true, message: 'Published 1 of 2' })

        const rows = await harness.context.db.Post.all()
        expect(rows.find((row) => row.title === 'a')?.status).toBe('published')
        expect(rows.find((row) => row.title === 'b')?.status ?? null).toBeNull()
      },
      BOOT,
    )

    test(
      'an unknown key is refused',
      async () => {
        expect(
          await contextAt(withBulkAction()).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'nope',
            ids: ['whatever'],
          }),
        ).toMatchObject({ bulkAction: false })
      },
      BOOT,
    )

    test(
      'hasAccess is re-checked on the server, so a hidden action cannot be invoked',
      async () => {
        const ids = await seedPosts()

        expect(
          await contextAt(withBulkAction({ hasAccess: () => false })).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids,
          }),
        ).toEqual({ bulkAction: false, error: 'Access denied' })

        expect((await harness.context.db.Post.all()).every((row) => row.status === null)).toBe(true)
      },
      BOOT,
    )

    describe('dispatch requires the list query access', () => {
      function run(query: AccessControl, session: Session | null) {
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const config = withBulkAction({ handler })
        config.lists.Post.access = { operation: { ...OPEN, query } }
        return contextAt(config, session)
          .serverAction({ listKey: 'Post', action: 'bulkAction', key: 'publish', ids: [] })
          .then((result) => ({ result, handler }))
      }

      test(
        'an anonymous session denied query never runs the handler',
        async () => {
          const { result, handler } = await run(() => false, null)
          expect(result).toEqual({ bulkAction: false, error: 'Access denied', noSession: true })
          expect(handler).not.toHaveBeenCalled()
        },
        BOOT,
      )

      test(
        'a signed-in session denied query never runs the handler',
        async () => {
          const { result, handler } = await run(() => false, { userId: 'u1' })
          expect(result).toEqual({ bulkAction: false, error: 'Access denied' })
          expect(handler).not.toHaveBeenCalled()
        },
        BOOT,
      )

      test(
        'a throwing query rule is refused without running the handler',
        async () => {
          const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
          try {
            const { result, handler } = await run(
              () => {
                throw new Error('boom')
              },
              { userId: 'u1' },
            )
            expect(result).toEqual({ bulkAction: false, error: 'Access denied' })
            expect(handler).not.toHaveBeenCalled()
          } finally {
            logged.mockRestore()
          }
        },
        BOOT,
      )

      test(
        'a filter-scoped session runs the handler',
        async () => {
          const { result, handler } = await run(() => ({ status: { equals: 'x' } }), {
            userId: 'u1',
          })
          expect(result).toEqual({ bulkAction: true, message: 'ran' })
          expect(handler).toHaveBeenCalledTimes(1)
        },
        BOOT,
      )
    })

    describe('dispatch takes the same strict hasAccess gate as the menu', () => {
      function withBulkHasAccess(hasAccess: () => unknown): OpenSaasConfig {
        const config = withBulkAction()
        const declared = config.lists.Post.ui?.listView?.bulkActions?.[0]
        if (!declared) throw new Error('bulk action missing')
        Object.assign(declared, { hasAccess })
        return config
      }

      test(
        'a truthy hasAccess other than true is refused',
        async () => {
          const ids = await seedPosts()

          expect(
            await contextAt(withBulkHasAccess(() => 'yes')).serverAction({
              listKey: 'Post',
              action: 'bulkAction',
              key: 'publish',
              ids,
            }),
          ).toEqual({ bulkAction: false, error: 'Access denied' })
          expect((await harness.context.db.Post.all()).every((row) => row.status === null)).toBe(
            true,
          )
        },
        BOOT,
      )

      test(
        'a throwing hasAccess is refused and logged',
        async () => {
          const ids = await seedPosts()
          const thrown = new Error('no role')
          const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
          try {
            expect(
              await contextAt(
                withBulkHasAccess(() => {
                  throw thrown
                }),
              ).serverAction({ listKey: 'Post', action: 'bulkAction', key: 'publish', ids }),
            ).toEqual({ bulkAction: false, error: 'Access denied' })
            expect(logged).toHaveBeenCalledWith(expect.stringContaining('hasAccess threw'), thrown)
            expect((await harness.context.db.Post.all()).every((row) => row.status === null)).toBe(
              true,
            )
          } finally {
            logged.mockRestore()
          }
        },
        BOOT,
      )

      test(
        'a hasAccess returning true runs the handler',
        async () => {
          const ids = await seedPosts()

          expect(
            await contextAt(withBulkHasAccess(() => true)).serverAction({
              listKey: 'Post',
              action: 'bulkAction',
              key: 'publish',
              ids,
            }),
          ).toEqual({ bulkAction: true, message: 'Published 2 of 2' })
        },
        BOOT,
      )
    })

    test(
      'a handler that throws a plain Error yields a generic message, and logs the real one',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const config = withBulkAction({
            handler: async () => {
              throw new Error('secret internal detail: connection string leaked')
            },
          })

          const result = await contextAt(config).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids: ['p1'],
          })

          expect(result).toEqual({ bulkAction: false, error: 'Action failed' })
          expect(logged.mock.calls.flat().some((arg) => arg instanceof Error)).toBe(true)
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'a driver failure reaches the client as the stack’s own message, and the driver text only the log',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        const text = 'null value in column "status" of relation "Post" violates not-null constraint'
        try {
          const config = withBulkAction({
            handler: async () => {
              throw driverError(text, '23502')
            },
          })

          const result = await contextAt(config).serverAction({
            listKey: 'Post',
            action: 'bulkAction',
            key: 'publish',
            ids: ['p1'],
          })

          expect(result).toEqual({
            bulkAction: false,
            error: 'The database refused this operation',
          })
          const cause = logged.mock.calls.flat().find((arg): arg is Error => arg instanceof Error)
          expect(cause?.message).toBe(text)
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )
  })

  describe('a row action', () => {
    async function seedPost(title = 'a', status: string | null = null): Promise<string> {
      const post = await harness.context.db.Post.create({ data: { title, status } })
      return String(post?.id)
    }

    test(
      'the handler runs with the list key, the id, the re-read row and the secured context',
      async () => {
        const id = await seedPost('a', 'draft')
        const seen: RowActionContext[] = []
        const config = withRowAction()
        const declared = config.lists.Post.ui?.listView?.rowActions?.[0]
        if (!declared) throw new Error('row action missing')
        const handler = declared.handler
        declared.handler = async (args) => {
          seen.push(args)
          return handler(args)
        }

        expect(
          await contextAt(config).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id,
          }),
        ).toEqual({ rowAction: true, message: 'Published' })

        expect(seen).toHaveLength(1)
        expect(seen[0]).toMatchObject({ listKey: 'Post', id, item: { id, status: 'draft' } })
        expect(seen[0].context.session).toEqual({ userId: 'u1' })
        expect((await harness.context.db.Post.all())[0]?.status).toBe('published')
      },
      BOOT,
    )

    test(
      'isAvailable is re-run against the re-read row, so a stale page cannot run it',
      async () => {
        const id = await seedPost('a', 'published')
        const handler = vi.fn(async () => ({ message: 'ran' }))

        expect(
          await contextAt(withRowAction({ handler })).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id,
          }),
        ).toEqual({ rowAction: false, error: 'This action was not run' })
        expect(handler).not.toHaveBeenCalled()
      },
      BOOT,
    )

    test(
      'a row that became denied answers exactly as a missing row does',
      async () => {
        const id = await seedPost('hidden', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const denied = withRowAction({ handler })
        denied.lists.Post.access = {
          operation: { ...OPEN, query: () => ({ title: { equals: 'visible' } }) },
        }

        const deniedOutcome = await contextAt(denied).serverAction({
          listKey: 'Post',
          action: 'rowAction',
          key: 'publish',
          id,
        })
        await harness.truncate()
        const missingOutcome = await contextAt(withRowAction({ handler })).serverAction({
          listKey: 'Post',
          action: 'rowAction',
          key: 'publish',
          id,
        })

        expect(deniedOutcome).toEqual(missingOutcome)
        expect(deniedOutcome).toEqual({ rowAction: false, error: 'This action was not run' })
        expect(handler).not.toHaveBeenCalled()
      },
      BOOT,
    )

    test(
      'hasAccess is re-checked on dispatch and answers as Silent failure',
      async () => {
        const id = await seedPost('a', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))

        expect(
          await contextAt(withRowAction({ handler, hasAccess: () => false })).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id,
          }),
        ).toEqual({ rowAction: false, error: 'This action was not run' })
        expect(handler).not.toHaveBeenCalled()
      },
      BOOT,
    )

    test(
      'a session hasAccess refuses never reads or locks the row',
      async () => {
        const id = await seedPost('a', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const query = vi.fn(() => true)
        const refusing = withRowAction({ handler, hasAccess: () => false })
        refusing.lists.Post.access = { operation: { ...OPEN, query } }
        const throwing = withRowAction({
          handler,
          hasAccess: () => {
            throw new Error('no role')
          },
        })
        throwing.lists.Post.access = { operation: { ...OPEN, query } }
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const refused = await contextAt(refusing).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id,
          })
          const threw = await contextAt(throwing).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id,
          })
          expect(refused).toEqual({ rowAction: false, error: 'This action was not run' })
          expect(threw).toEqual(refused)
          expect(query).not.toHaveBeenCalled()
          expect(handler).not.toHaveBeenCalled()
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'an isAvailable that resolves asynchronously is not run and is logged',
      async () => {
        const id = await seedPost('a', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const config = withRowAction({ handler })
        const declared = config.lists.Post.ui?.listView?.rowActions?.[0]
        if (!declared) throw new Error('row action missing')
        Object.assign(declared, { isAvailable: async () => false })
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          expect(
            await contextAt(config).serverAction({
              listKey: 'Post',
              action: 'rowAction',
              key: 'publish',
              id,
            }),
          ).toEqual({ rowAction: false, error: 'This action was not run' })
          expect(handler).not.toHaveBeenCalled()
          expect(logged).toHaveBeenCalledWith(expect.stringContaining('non-boolean'))
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'a hasAccess that throws answers as Silent failure and is logged',
      async () => {
        const id = await seedPost('a', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const thrown = new Error('no role')
        const hasAccess = () => {
          throw thrown
        }
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          expect(
            await contextAt(withRowAction({ handler, hasAccess })).serverAction({
              listKey: 'Post',
              action: 'rowAction',
              key: 'publish',
              id,
            }),
          ).toEqual({ rowAction: false, error: 'This action was not run' })
          expect(handler).not.toHaveBeenCalled()
          expect(logged).toHaveBeenCalledWith(expect.stringContaining('hasAccess threw'), thrown)
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    describe('dispatch takes the same strict hasAccess gate as the menu', () => {
      function withRowHasAccess(
        handler: RowAction['handler'],
        hasAccess: () => unknown,
      ): OpenSaasConfig {
        const config = withRowAction({ handler })
        const declared = config.lists.Post.ui?.listView?.rowActions?.[0]
        if (!declared) throw new Error('row action missing')
        Object.assign(declared, { hasAccess })
        return config
      }

      test(
        'a truthy hasAccess other than true is refused as Silent failure',
        async () => {
          const id = await seedPost('a', 'draft')
          const handler = vi.fn(async () => ({ message: 'ran' }))

          expect(
            await contextAt(withRowHasAccess(handler, () => 'yes')).serverAction({
              listKey: 'Post',
              action: 'rowAction',
              key: 'publish',
              id,
            }),
          ).toEqual({ rowAction: false, error: 'This action was not run' })
          expect(handler).not.toHaveBeenCalled()
        },
        BOOT,
      )

      test(
        'a throwing hasAccess is refused as Silent failure',
        async () => {
          const id = await seedPost('a', 'draft')
          const handler = vi.fn(async () => ({ message: 'ran' }))
          const thrown = new Error('no role')
          const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
          try {
            expect(
              await contextAt(
                withRowHasAccess(handler, () => {
                  throw thrown
                }),
              ).serverAction({ listKey: 'Post', action: 'rowAction', key: 'publish', id }),
            ).toEqual({ rowAction: false, error: 'This action was not run' })
            expect(handler).not.toHaveBeenCalled()
            expect(logged).toHaveBeenCalledWith(expect.stringContaining('hasAccess threw'), thrown)
          } finally {
            logged.mockRestore()
          }
        },
        BOOT,
      )

      test(
        'a hasAccess returning true runs the handler',
        async () => {
          const id = await seedPost('a', 'draft')
          const handler = vi.fn(async () => ({ message: 'ran' }))

          expect(
            await contextAt(withRowHasAccess(handler, () => true)).serverAction({
              listKey: 'Post',
              action: 'rowAction',
              key: 'publish',
              id,
            }),
          ).toEqual({ rowAction: true, message: 'ran' })
          expect(handler).toHaveBeenCalledTimes(1)
        },
        BOOT,
      )
    })

    test(
      'an isAvailable that throws answers as Silent failure and is logged',
      async () => {
        const id = await seedPost('a', 'draft')
        const handler = vi.fn(async () => ({ message: 'ran' }))
        const thrown = new Error('bad row')
        const isAvailable = () => {
          throw thrown
        }
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          expect(
            await contextAt(withRowAction({ handler, isAvailable })).serverAction({
              listKey: 'Post',
              action: 'rowAction',
              key: 'publish',
              id,
            }),
          ).toEqual({ rowAction: false, error: 'This action was not run' })
          expect(handler).not.toHaveBeenCalled()
          expect(logged).toHaveBeenCalledWith(expect.stringContaining('isAvailable threw'), thrown)
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'on an int autoincrement list the handler gets the parsed id and can write with it',
      async () => {
        const ticket = await harness.context.db.Ticket.create({ data: { status: 'open' } })
        if (ticket === null) throw new Error('ticket not created')
        const seen: unknown[] = []
        const config = schemaConfig()
        config.lists.Ticket.ui = {
          listView: {
            rowActions: [
              {
                key: 'close',
                label: 'Close',
                handler: async ({ id, context }) => {
                  seen.push(id)
                  const updated = await context.db.Ticket.update({
                    where: { id },
                    data: { status: 'closed' },
                  })
                  return { message: updated ? 'Closed' : 'Not closed' }
                },
              },
            ],
          },
        }

        expect(
          await contextAt(config).serverAction({
            listKey: 'Ticket',
            action: 'rowAction',
            key: 'close',
            id: String(ticket.id),
          }),
        ).toEqual({ rowAction: true, message: 'Closed' })
        expect(seen).toEqual([ticket.id])
        expect(typeof seen[0]).toBe('number')
        expect((await harness.context.db.Ticket.all())[0]?.status).toBe('closed')
      },
      BOOT,
    )

    test(
      'an id the list key cannot hold is not run',
      async () => {
        const handler = vi.fn(async () => ({ message: 'ran' }))
        expect(
          await contextAt(withRowAction({ handler })).serverAction({
            listKey: 'Post',
            action: 'rowAction',
            key: 'publish',
            id: 'not-a-uuid',
          }),
        ).toEqual({ rowAction: false, error: 'This action was not run' })
        expect(handler).not.toHaveBeenCalled()
      },
      BOOT,
    )

    test(
      'an unknown key is refused and never answers success',
      async () => {
        const result = await contextAt(withRowAction()).serverAction({
          listKey: 'Post',
          action: 'rowAction',
          key: 'nope',
          id: 'whatever',
        })
        expect(result).toMatchObject({ rowAction: false })
        expect(result).not.toHaveProperty('success')
      },
      BOOT,
    )

    test(
      'the handler runs inside the transaction, so its write rolls back when it throws',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const id = await seedPost('a', 'draft')
          const result = await contextAt(
            withRowAction({
              handler: async ({ id: rowId, context }) => {
                const updated = await context.db.Post.update({
                  where: { id: rowId },
                  data: { status: 'published' },
                })
                if (updated === null) throw new Error('write denied')
                throw new Error('after the write')
              },
            }),
          ).serverAction({ listKey: 'Post', action: 'rowAction', key: 'publish', id })
          expect(result).toEqual({ rowAction: false, error: 'Action failed' })
          expect((await harness.context.db.Post.all())[0]?.status).toBe('draft')
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )

    test(
      'the handler context is transaction-bound, so it can take a row lock',
      async () => {
        const id = await seedPost('a', 'draft')
        const result = await contextAt(
          withRowAction({
            handler: async ({ id: rowId, context }) => {
              const locked = await context.db.Post.where({ id: { equals: rowId } })
                .forUpdate()
                .first()
              return { message: locked === null ? 'not locked' : 'locked' }
            },
          }),
        ).serverAction({ listKey: 'Post', action: 'rowAction', key: 'publish', id })
        expect(result).toEqual({ rowAction: true, message: 'locked' })
      },
      BOOT,
    )

    test(
      'a handler that throws a plain Error yields a generic message',
      async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
          const id = await seedPost('a', 'draft')
          const result = await contextAt(
            withRowAction({
              handler: async () => {
                throw new Error('secret internal detail')
              },
            }),
          ).serverAction({ listKey: 'Post', action: 'rowAction', key: 'publish', id })
          expect(result).toEqual({ rowAction: false, error: 'Action failed' })
        } finally {
          logged.mockRestore()
        }
      },
      BOOT,
    )
  })

  describe('an update that says what its form opened with', () => {
    async function seed(data: Record<string, unknown> = {}): Promise<string> {
      const row = await harness.context.db.Post.create({
        data: { title: 'Opened', status: 'draft', ...data },
      })
      return String(row?.id)
    }

    function save(
      id: string,
      data: Record<string, unknown>,
      opened: Record<string, unknown>,
      context: Pick<StackContext<AccessControlledDB>, 'serverAction'> = harness.context,
    ): Promise<unknown> {
      return context.serverAction({ listKey: 'Post', action: 'update', id, data, opened })
    }

    test('writes nothing and answers with the saved value when an edited field changed', async () => {
      const id = await seed()
      await harness.context.db.Post.update({ where: { id }, data: { title: 'Theirs' } })

      const result = await save(
        id,
        { title: 'Mine', status: 'published' },
        { title: 'Opened', status: 'draft' },
      )

      expect(result).toMatchObject({ success: false, changed: { title: 'Theirs' } })
      expect(await harness.context.db.Post.all()).toMatchObject([
        { title: 'Theirs', status: 'draft' },
      ])
    })

    test('saves when only a field it does not edit changed, and answers with what is stored', async () => {
      const id = await seed()
      await harness.context.db.Post.update({ where: { id }, data: { status: 'published' } })

      expect(await save(id, { title: 'Mine' }, { title: 'Opened' })).toEqual({
        success: true,
        data: { id, saved: { title: 'Mine' } },
      })
      expect(await harness.context.db.Post.all()).toMatchObject([
        { title: 'Mine', status: 'published' },
      ])
    })

    test('saves when the other person already saved the same value', async () => {
      const id = await seed()
      await harness.context.db.Post.update({ where: { id }, data: { title: 'Same' } })

      expect(await save(id, { title: 'Same' }, { title: 'Opened' })).toMatchObject({
        success: true,
      })
    })

    test('compares a to-one relationship by its related id', async () => {
      const [ada, grace] = await Promise.all(
        ['Ada', 'Grace'].map(async (name) =>
          String((await harness.context.db.User.create({ data: { name } }))?.id),
        ),
      )
      const id = await seed({ author: { connect: { id: ada } } })

      expect(await save(id, { author: null }, { author: ada })).toMatchObject({
        success: true,
        data: { saved: { author: null } },
      })
      expect(await save(id, { author: { connect: { id: grace } } }, { author: ada })).toMatchObject(
        { success: false, changed: { author: null } },
      )
      expect(
        await save(id, { author: { connect: { id: grace } } }, { author: null }),
      ).toMatchObject({ success: true, data: { saved: { author: grace } } })
    })

    test('answers with what a hook stored, not with what was sent', async () => {
      const id = await seed()
      const trimming = schemaConfig()
      trimming.lists.Post.hooks = {
        resolveInput: async ({ resolvedData }) => ({
          ...resolvedData,
          title: String(resolvedData.title).trim(),
        }),
      }

      expect(
        await save(id, { title: ' Mine ' }, { title: 'Opened' }, contextAt(trimming)),
      ).toMatchObject({ success: true, data: { saved: { title: 'Mine' } } })
    })

    test('never tells the session about a field it may not read', async () => {
      const id = await seed({ status: 'secret' })
      const closed = schemaConfig()
      closed.lists.Post.fields.status = text({ access: { read: () => false } })
      closed.lists.Post.fields.author = relationship({
        ref: 'User.posts',
        access: { read: () => false },
      })

      const result = await save(
        id,
        { status: 'guess', author: null },
        { status: 'wrong', author: 'wrong' },
        contextAt(closed),
      )

      expect(result).toEqual({ success: true, data: { id, saved: {} } })
    })

    test('compares and answers with what the browser is sent of a field', async () => {
      const user = await harness.context.db.User.create({
        data: { name: 'Ada', apiToken: 'secret' },
      })

      expect(
        await harness.context.serverAction({
          listKey: 'User',
          action: 'update',
          id: String(user?.id),
          data: { apiToken: 'new' },
          opened: { apiToken: null },
        }),
      ).toMatchObject({ success: true, data: { saved: { apiToken: null } } })
    })

    test('is denied like any update when the row is out of reach', async () => {
      const id = await seed()
      const denied = schemaConfig()
      denied.lists.Post.access = { operation: { ...OPEN, update: () => false } }

      expect(await save(id, { title: 'Mine' }, { title: 'Opened' }, contextAt(denied))).toEqual({
        success: false,
        error: 'Access denied or operation failed',
      })
      expect(
        await save('00000000-0000-4000-8000-000000000000', { title: 'x' }, { title: 'y' }),
      ).toEqual({ success: false, error: 'Access denied or operation failed' })
    })

    test('a value that differs on every read is not taken for a change', async () => {
      const id = await seed()
      let reads = 0
      const signed = schemaConfig()
      signed.lists.Post.fields.title = text({
        hooks: { resolveOutput: ({ value }) => `${value}?signature=${(reads += 1)}` },
      })

      expect(
        await save(id, { title: 'Mine' }, { title: 'Opened?signature=0' }, contextAt(signed)),
      ).toMatchObject({ success: true })
    })

    test('a list with integer ids is checked too', async () => {
      const ticket = await harness.context.db.Ticket.create({ data: { status: 'open' } })

      expect(
        await harness.context.serverAction({
          listKey: 'Ticket',
          action: 'update',
          id: String(ticket?.id),
          data: { status: 'closed' },
          opened: { status: 'waiting' },
        }),
      ).toMatchObject({ success: false, changed: { status: 'open' } })
    })
  })

  describe('an inline cell edit', () => {
    test(
      'it updates the one field it names, and deletes nothing',
      async () => {
        const created = await harness.context.db.Post.create({ data: { title: 'Old' } })

        expect(
          await harness.context.serverAction({
            listKey: 'Post',
            action: 'updateRelated',
            id: String(created?.id),
            field: 'title',
            value: 'New',
          }),
        ).toEqual({ updated: true })

        expect(await harness.context.db.Post.all()).toMatchObject([{ title: 'New' }])
      },
      BOOT,
    )

    test(
      'a denied edit is a generic failure, with no denied-versus-absent tell',
      async () => {
        const created = await harness.context.db.Post.create({ data: { title: 'Old' } })
        const denied = schemaConfig()
        denied.lists.Post.access = { operation: { ...OPEN, update: () => false } }

        const onExisting = await contextAt(denied).serverAction({
          listKey: 'Post',
          action: 'updateRelated',
          id: String(created?.id),
          field: 'title',
          value: 'New',
        })
        const onAbsent = await contextAt(denied).serverAction({
          listKey: 'Post',
          action: 'updateRelated',
          id: '00000000-0000-4000-8000-000000000000',
          field: 'title',
          value: 'New',
        })

        expect(onExisting).toEqual({ updated: false, error: 'Access denied or operation failed' })
        expect(onAbsent).toEqual(onExisting)
      },
      BOOT,
    )

    test(
      'a validation failure comes back with its reason, so the cell can revert',
      async () => {
        const created = await harness.context.db.Post.create({ data: { title: 'Old' } })
        const validating = schemaConfig()
        validating.lists.Post.hooks = {
          validate: async (args) => {
            if (args.operation === 'delete') return
            if (args.resolvedData.title === 'spam') {
              args.addValidationError('Title cannot contain "spam"')
            }
          },
        }

        const result = await contextAt(validating).serverAction({
          listKey: 'Post',
          action: 'updateRelated',
          id: String(created?.id),
          field: 'title',
          value: 'spam',
        })

        expect(result).toMatchObject({ updated: false })
        expect((result as { error?: string }).error).toContain('spam')
        expect(await harness.context.db.Post.all()).toMatchObject([{ title: 'Old' }])
      },
      BOOT,
    )

    describe('that says what the cell opened with', () => {
      async function seed(): Promise<string> {
        const row = await harness.context.db.Post.create({
          data: { title: 'Opened', status: 'draft' },
        })
        return String(row?.id)
      }

      function edit(
        id: string,
        { value, opened }: { value: unknown; opened: unknown },
        context: Pick<StackContext<AccessControlledDB>, 'serverAction'> = harness.context,
      ): Promise<unknown> {
        return context.serverAction({
          listKey: 'Post',
          action: 'updateRelated',
          id,
          field: 'title',
          value,
          opened,
        })
      }

      test('writes nothing and answers with the saved value when the cell changed', async () => {
        const id = await seed()
        await harness.context.db.Post.update({ where: { id }, data: { title: 'Theirs' } })

        expect(await edit(id, { value: 'Mine', opened: 'Opened' })).toEqual({
          updated: false,
          error: 'Someone else changed this record since you opened it, so nothing was saved.',
          changed: { title: 'Theirs' },
        })
        expect(await harness.context.db.Post.all()).toMatchObject([{ title: 'Theirs' }])
      })

      test('treats a cell that opened empty as opened', async () => {
        const id = await seed()

        expect(await edit(id, { value: 'Mine', opened: null })).toMatchObject({
          updated: false,
          changed: { title: 'Opened' },
        })
      })

      test('saves when another cell of the row changed, and answers with what is stored', async () => {
        const id = await seed()
        await harness.context.db.Post.update({ where: { id }, data: { status: 'published' } })

        expect(await edit(id, { value: 'Mine', opened: 'Opened' })).toEqual({
          updated: true,
          saved: { title: 'Mine' },
        })
        expect(await harness.context.db.Post.all()).toMatchObject([
          { title: 'Mine', status: 'published' },
        ])
      })

      test('never tells the session about a field it may not read', async () => {
        const id = await seed()
        const closed = schemaConfig()
        closed.lists.Post.fields.title = text({ access: { read: () => false } })

        expect(await edit(id, { value: 'guess', opened: 'wrong' }, contextAt(closed))).toEqual({
          updated: true,
          saved: {},
        })
      })

      test('is denied like any cell edit when the row is out of reach', async () => {
        const id = await seed()
        const denied = schemaConfig()
        denied.lists.Post.access = { operation: { ...OPEN, update: () => false } }
        const refusal = { updated: false, error: 'Access denied or operation failed' }

        expect(await edit(id, { value: 'Mine', opened: 'Opened' }, contextAt(denied))).toEqual(
          refusal,
        )
        expect(
          await edit('00000000-0000-4000-8000-000000000000', { value: 'x', opened: 'y' }),
        ).toEqual(refusal)
      })
    })
  })
})
