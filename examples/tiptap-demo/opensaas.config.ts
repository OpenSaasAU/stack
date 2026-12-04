import { config, list } from '@opensaas/stack-core'
import { text, timestamp, relationship } from '@opensaas/stack-core/fields'
import { richText, defaultRichTextFeatures } from '@opensaas/stack-tiptap/fields'
import type { AccessControl } from '@opensaas/stack-core'
import type { Lists } from '@/.opensaas/lists'

const isSignedIn: AccessControl = ({ session: _session }): boolean => {
  return true
}

const isAuthor: AccessControl = ({ session: _session }): boolean => {
  return true
}

const isOwner: AccessControl = ({ session: _session, item: _item }): boolean => {
  return true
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
        articles: relationship({
          ref: 'Article.author',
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

    Article: list<Lists.Article.TypeInfo>({
      fields: {
        title: text({
          validation: { isRequired: true },
        }),
        slug: text({
          validation: { isRequired: true },
          isIndexed: 'unique',
        }),
        content: richText({
          validation: { isRequired: true },
          ui: {
            placeholder: 'Write your article content here...',
            minHeight: 300,
            maxHeight: 800,
          },
        }),
        excerpt: richText({
          features: { ...defaultRichTextFeatures, link: {} },
          ui: {
            placeholder: 'Write a brief excerpt...',
            minHeight: 150,
          },
        }),
        publishedAt: timestamp(),
        author: relationship({
          ref: 'User.articles',
        }),
      },
      access: {
        operation: {
          query: () => true,
          create: isSignedIn,
          update: isAuthor,
          delete: isAuthor,
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData }) => {
          let result = { ...resolvedData }

          if (operation === 'create' && !result?.slug && typeof result?.title === 'string') {
            const slug = result.title
              .toLowerCase()
              .replace(/[^\w\s-]/g, '')
              .replace(/\s+/g, '-')
              .replace(/--+/g, '-')
              .trim()
            result.slug = slug
          }

          return result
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
    },
  },
})
