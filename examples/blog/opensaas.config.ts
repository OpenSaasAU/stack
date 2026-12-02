import { config, list } from '@opensaas/stack-core'
import {
  text,
  relationship,
  select,
  timestamp,
  calendarDay,
  password,
  virtual,
  checkbox,
  integer,
} from '@opensaas/stack-core/fields'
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
    timestamps: true,
  },

  lists: {
    Settings: list<Lists.Settings.TypeInfo>({
      fields: {
        siteName: text({
          validation: { isRequired: true },
          defaultValue: 'My Blog',
        }),
        maintenanceMode: checkbox({
          defaultValue: false,
        }),
        maxUploadSize: integer({
          defaultValue: 10,
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
      isSingleton: true,
    }),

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
        }),
        posts: relationship({
          ref: 'Post.author',
          many: true,
        }),
        displayName: virtual({
          type: 'string',
          needs: ['name', 'email'],
          hooks: {
            resolveOutput: ({ item }) => {
              return `${item.name || 'Unknown'} (${item.email || 'no-email'})`
            },
          },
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
          isIndexed: true,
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
        publishDate: calendarDay({
          validation: { isRequired: false },
          db: { map: 'publish_date' },
        }),
        publishedAt: timestamp(),
        author: relationship({
          ref: 'User.posts',
        }),
        tags: relationship({
          ref: 'PostTag.post',
          many: true,
          ui: { itemView: { columns: ['tag'], removeAction: 'delete' } },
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
        resolveInput: async ({ resolvedData, item }) => {
          if (resolvedData?.status === 'published' && !item?.publishedAt) {
            return {
              ...resolvedData,
              publishedAt: new Date().toISOString(),
            }
          }
          return { ...resolvedData }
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

    Tag: list<Lists.Tag.TypeInfo>({
      fields: {
        name: text({ validation: { isRequired: true }, isIndexed: 'unique' }),
        posts: relationship({
          ref: 'PostTag.tag',
          many: true,
          ui: { itemView: { columns: ['post'], removeAction: 'delete' } },
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: isSignedIn,
          update: isSignedIn,
          delete: isSignedIn,
        },
      },
    }),

    PostTag: list<Lists.PostTag.TypeInfo>({
      fields: {
        post: relationship({ ref: 'Post.tags' }),
        tag: relationship({ ref: 'Tag.posts' }),
      },
      db: {
        indexes: [{ fields: ['post', 'tag'], unique: true }],
      },
      access: {
        operation: {
          query: () => true,
          create: isSignedIn,
          update: isSignedIn,
          delete: isSignedIn,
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
  },
})
