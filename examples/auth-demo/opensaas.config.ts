import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import type { AccessControl } from '@opensaas/stack-core'
import type { Lists } from '@/.opensaas/lists'

const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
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

      rateLimit: { enabled: true, storage: 'database' },

      extendUserList: {
        fields: {
          posts: relationship({
            ref: 'Post.author',
            many: true,
          }),
        },
      },

      access: {
        user: {
          operation: {
            query: isSignedIn,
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
            { label: 'Draft', value: 'draft' },
            { label: 'Published', value: 'published' },
          ],
          defaultValue: 'draft',
          ui: { displayMode: 'segmented-control' },
        }),
        publishedAt: timestamp(),
        author: relationship({ ref: 'User.posts' }),
      },
      access: {
        operation: {
          query: ({ session }) => {
            if (!session) {
              return { status: { equals: 'published' } }
            }
            return true
          },
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData, item }) => {
          const data = { ...resolvedData }
          if (operation === 'create' && data.status === 'published') {
            data.publishedAt = new Date().toISOString()
          } else if (operation === 'update' && data.status === 'published' && !item?.publishedAt) {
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
  },

  ui: {
    basePath: '/admin',
  },
})
