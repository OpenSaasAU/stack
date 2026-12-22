import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp, integer } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import type { AccessControl, Session } from '@opensaas/stack-core'
import type { Lists } from './.opensaas/lists'

const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
}

const isAuthor: AccessControl = ({ session }) => {
  if (!session) return false
  return {
    authorId: { equals: session.userId },
  }
}

const isOwner: AccessControl = ({ session }) => {
  if (!session) return false
  return {
    ownerId: { equals: session.userId },
  }
}

const isSelf: AccessControl = ({ session }) => {
  if (!session) return false
  return { id: { equals: session.userId } }
}

const isPublishedOrOwn: AccessControl = ({ session }) => {
  const published = { status: { equals: 'published' } }
  if (!session) return published
  return { OR: [published, { authorId: { equals: session.userId } }] }
}

function isSessionUserOrCleared(value: unknown, userId: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof userId !== 'string') return false
  if (value === userId) return true
  if (typeof value !== 'object' || !('connect' in value)) return false
  const target = value.connect
  return typeof target === 'object' && target !== null && 'id' in target && target.id === userId
}

const linksOnlyToSessionUser =
  (field: string) =>
  ({ session, inputData }: { session: Session | null; inputData?: Record<string, unknown> }) =>
    isSessionUserOrCleared(inputData?.[field], session?.userId) &&
    isSessionUserOrCleared(inputData?.[`${field}Id`], session?.userId)

export default config({
  plugins: [
    authPlugin({
      emailAndPassword: {
        enabled: true,
        minPasswordLength: 8,
        requireConfirmation: true,
        sendResetPassword: async ({ user, url }) => {
          if (process.env.NODE_ENV === 'production') {
            throw new Error(
              'emailAndPassword.sendResetPassword is not configured: supply an email transport before sending password resets in production.',
            )
          }
          console.log(`Password reset for ${user.email}: ${url}`)
        },
      },

      passwordReset: {
        enabled: true,
      },

      sessionFields: ['userId', 'email', 'name'],

      rateLimit: {
        enabled:
          process.env.E2E_DISABLE_RATE_LIMITING !== 'true' &&
          (process.env.NODE_ENV === 'production' || process.env.DISABLE_RATE_LIMITING !== 'true'),
      },

      extendUserList: {
        fields: {
          accounts: relationship({
            ref: 'Account.user',
            many: true,
            ui: {
              itemView: {
                columns: ['providerId', 'accountId'],
                removeAction: 'none',
              },
            },
          }),
          sessions: relationship({
            ref: 'Session.user',
            many: true,
            ui: {
              itemView: {
                columns: ['ipAddress', 'userAgent', 'expiresAt'],
                removeAction: 'none',
              },
            },
          }),
          posts: relationship({
            ref: 'Post.author',
            many: true,
            ui: {
              itemView: {
                columns: ['title', 'status', 'viewCount'],
                sum: ['viewCount'],
                removeAction: 'disconnect',
              },
            },
          }),
          notes: relationship({
            ref: 'Note.owner',
            many: true,
            ui: {
              itemView: {
                columns: ['body'],
                removeAction: 'delete',
              },
            },
          }),
        },
      },

      access: {
        user: {
          operation: {
            query: isSelf,
            update: ({ session, item }) => session?.userId === item.id,
            delete: ({ session, item }) => session?.userId === item.id,
          },
        },
      },
      fieldAccess: {
        user: {
          email: { update: () => false },
        },
      },
    }),
  ],

  db: {
    provider: 'postgresql',
  },

  lists: {
    Post: list<Lists.Post.TypeInfo>({
      fields: {
        title: text({
          validation: { isRequired: true },
          access: {
            read: () => true,
            create: isSignedIn,
            update: ({ session, item }) => !!session && session.userId === item.authorId,
          },
        }),
        slug: text({
          validation: { isRequired: true },
          isIndexed: 'unique',
        }),
        content: text({
          ui: { displayMode: 'textarea' },
          access: {
            read: () => true,
            create: isSignedIn,
            update: ({ session, item }) => !!session && session.userId === item.authorId,
          },
        }),
        internalNotes: text({
          ui: { displayMode: 'textarea' },
          access: {
            read: ({ session, item }) => !!session && session.userId === item.authorId,
            create: isSignedIn,
            update: ({ session, item }) => !!session && session.userId === item.authorId,
          },
        }),
        status: select({
          options: [
            { label: 'Draft', value: 'draft', ui: { variant: 'secondary' } },
            { label: 'Published', value: 'published', ui: { variant: 'success' } },
          ],
          defaultValue: 'draft',
          ui: { displayMode: 'segmented-control' },
        }),
        publishedAt: timestamp(),
        viewCount: integer({ defaultValue: 0 }),
        author: relationship({
          ref: 'User.posts',
          access: {
            read: () => true,
            create: linksOnlyToSessionUser('author'),
            update: linksOnlyToSessionUser('author'),
          },
        }),
      },
      access: {
        operation: {
          query: isPublishedOrOwn,
          create: isSignedIn,
          update: isAuthor,
          delete: isAuthor,
        },
      },
      ui: {
        navCount: true,
        avatar: true,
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
                  if (updated) published++
                }
                return { message: `Published ${published} of ${ids.length}` }
              },
            },
          ],
          rowActions: [
            {
              key: 'publish',
              label: 'Publish now',
              icon: 'send',
              isAvailable: ({ item }) => item.status !== 'published',
              handler: async ({ id, context }) => {
                const updated = await context.db.Post.update({
                  where: { id },
                  data: { status: 'published' },
                })
                return { message: updated ? 'Post published' : 'Post not published' }
              },
            },
          ],
          presets: [
            {
              key: 'my-drafts',
              label: 'My drafts',
              search: ({ session }) => `status:draft author:#${session?.userId ?? ''}`,
              sort: { field: 'title', direction: 'asc' },
              hasAccess: ({ session }) => typeof session?.userId === 'string',
            },
          ],
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData, item, context }) => {
          let data = { ...resolvedData }

          if (operation === 'create' && context.session?.userId) {
            data.author = { connect: { id: context.session.userId } }
          }

          if (operation === 'create' && data?.status === 'published') {
            data.publishedAt = new Date().toISOString()
          } else if (operation === 'update' && data?.status === 'published' && !item?.publishedAt) {
            data.publishedAt = new Date().toISOString()
          }

          return data
        },
        validateInput: async (args) => {
          if (args.operation === 'delete') return
          const { resolvedData, addValidationError } = args
          if (
            resolvedData.title &&
            typeof resolvedData.title === 'string' &&
            resolvedData.title.toLowerCase().includes('spam')
          ) {
            addValidationError('Title cannot contain the word "spam"')
          }
        },
      },
    }),

    Note: list<Lists.Note.TypeInfo>({
      fields: {
        body: text({ validation: { isRequired: true }, ui: { displayMode: 'textarea' } }),
        owner: relationship({
          ref: 'User.notes',
          access: {
            create: linksOnlyToSessionUser('owner'),
            update: linksOnlyToSessionUser('owner'),
          },
        }),
      },
      access: {
        operation: {
          query: isOwner,
          create: isSignedIn,
          update: isOwner,
          delete: isOwner,
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData, context }) => {
          const data = { ...resolvedData }
          if (operation === 'create' && context.session?.userId) {
            data.owner = { connect: { id: context.session.userId } }
          }
          return data
        },
      },
    }),
  },

  ui: {
    basePath: '/admin',
  },
})
