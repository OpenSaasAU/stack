import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp, password } from '@opensaas/stack-core/fields'
import type { Lists } from './.opensaas/lists'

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
        }),
        favoriteColor: text({
          ui: {
            fieldType: 'color',
          },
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
          update: () => true,
          delete: () => true,
        },
      },
    }),

    Post: list<Lists.Post.TypeInfo>({
      fields: {
        title: text({
          validation: { isRequired: true },
        }),
        slug: text({
          validation: { isRequired: true },
          isIndexed: 'unique',
          ui: {
            fieldType: 'slug',
          },
        }),
        content: text({
          ui: { displayMode: 'textarea' },
        }),
        themeColor: text({
          ui: {
            fieldType: 'color',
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
          query: () => true,
          create: () => true,
          update: () => true,
          delete: () => true,
        },
      },
      hooks: {
        resolveInput: async ({ operation, resolvedData, item }) => {
          const result = { ...resolvedData }

          if (result.status === 'published' && !item?.publishedAt) {
            result.publishedAt = new Date().toISOString()
          }

          if (
            operation === 'create' &&
            !result.slug &&
            result.title &&
            typeof result.title === 'string'
          ) {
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
      preset: 'neon',
      radius: 0.75,
    },
  },
})
