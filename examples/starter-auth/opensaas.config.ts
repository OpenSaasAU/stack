import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp, integer } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import type { AccessControl } from '@opensaas/stack-core'
import type { Lists } from './.opensaas/lists'

const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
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
      ownedBy: 'author',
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
        author: relationship({ ref: 'User.posts', ui: { itemView: { fieldMode: 'read' } } }),
      },
      access: {
        operation: {
          query: isPublishedOrOwn,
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
                return { message: `Published ${published} of ${ids.length}`, changed: published }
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
                return {
                  message: updated ? 'Post published' : 'Post not published',
                  changed: updated ? 1 : 0,
                }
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
        resolveInput: async ({ operation, resolvedData, item }) => {
          const data = { ...resolvedData }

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
      ownedBy: 'owner',
      fields: {
        body: text({ validation: { isRequired: true }, ui: { displayMode: 'textarea' } }),
        owner: relationship({ ref: 'User.notes', ui: { itemView: { fieldMode: 'read' } } }),
      },
    }),
  },

  ui: {
    basePath: '/admin',
  },
})
