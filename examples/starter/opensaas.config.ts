import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp, password } from '@opensaas/stack-core/fields'
import type { AccessControl } from '@opensaas/stack-core'
import type { Lists } from '@/.opensaas/lists'

const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
}

const isAuthor: AccessControl = ({ session }) => {
  if (!session) return false
  return {
    authorId: { equals: session.userId },
  }
}

const isAuthorOfItem = ({ session, item }: Parameters<AccessControl>[0]): boolean => {
  return !!session && session.userId === item!.authorId
}

const isOwner = ({ session, item }: Parameters<AccessControl>[0]): boolean => {
  return !!session && session.userId === item?.id
}

export default config({
  db: {
    provider: 'postgresql',
  },

  lists: {
    User: list<Lists.User.TypeInfo>({
      fields: {
        name: text({
          validation: { isRequired: true },
        }),
        email: text({
          validation: { isRequired: true },
          isIndexed: 'unique',
        }),
        password: password({
          validation: { isRequired: true },
          access: { read: () => false },
        }),
        posts: relationship({
          ref: 'Post.author',
          many: true,
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: isOwner,
          delete: isOwner,
        },
      },
    }),

    Post: list<Lists.Post.TypeInfo>({
      fields: {
        title: text({
          validation: { isRequired: true },
          access: {
            read: () => true,
            create: isSignedIn,
            update: isAuthorOfItem,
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
            update: isAuthorOfItem,
          },
        }),
        internalNotes: text({
          ui: { displayMode: 'textarea' },
          access: {
            read: isAuthorOfItem,
            create: isSignedIn,
            update: isAuthorOfItem,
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
        author: relationship({
          ref: 'User.posts',
        }),
      },
      access: {
        operation: {
          query: ({ session }) => {
            if (!session) {
              return { status: { equals: 'published' } }
            }
            return true
          },
          create: isSignedIn,
          update: isAuthor,
          delete: isAuthor,
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData, item, context }) => {
          const data = { ...resolvedData }
          if (operation === 'create' && !data.author && !data.authorId && context.session?.userId) {
            data.author = { connect: { id: context.session.userId } }
          }
          if (data.status === 'published' && !item?.publishedAt) {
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
        beforeOperation: async (args) => {
          if (args.operation === 'create') {
            console.log(`About to ${args.operation} post: new`)
          } else {
            console.log(`About to ${args.operation} post:`, args.item?.id)
          }
        },
        afterOperation: async (args) => {
          if (args.operation === 'create' || args.operation === 'update') {
            console.log(`Successfully ${args.operation}d post:`, args.item.id)
          } else if (args.operation === 'delete') {
            console.log(`Successfully deleted post:`, args.originalItem.id)
          }
        },
      },
    }),
  },

  session: {
    getSession: async () => {
      return null
    },
  },

  ui: {
    basePath: '/admin',
    theme: {
      preset: 'modern',
      colors: {
        primary: '#16a34a',
        primaryForeground: '#ffffff',
        ring: '#16a34a',
      },
      darkColors: {
        primary: '#4ade80',
        primaryForeground: '#052e16',
        ring: '#4ade80',
      },
      fonts: {
        sans: 'var(--font-inter), system-ui, sans-serif',
      },
    },
  },
})
