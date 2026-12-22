import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import { mcp } from '@opensaas/stack-auth/plugins'
import { jwt } from 'better-auth/plugins'
import type { AccessControl } from '@opensaas/stack-core'
import { z } from 'zod'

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
      emailAndPassword: { enabled: true },
      betterAuthPlugins: [
        jwt(),
        mcp({
          loginPage: '/sign-in',
          consentPage: '/consent',
          allowDynamicClientRegistration: true,
          allowUnauthenticatedClientRegistration: true,
          scopes: ['openid', 'profile', 'email', 'mcp:read', 'mcp:write', 'offline_access'],
          resource: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/mcp`,
        }),
      ],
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

  mcp: {
    enabled: true,
    basePath: '/api/mcp',
    scopes: { read: 'mcp:read', write: 'mcp:write' },
    defaultTools: { read: true },
  },

  lists: {
    Post: list({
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
          query: isPublishedOrOwn,
        },
      },
      hooks: {
        resolveInput: async ({ resolvedData, item }) => {
          const data = { ...resolvedData }
          if (data.status === 'published' && !item?.publishedAt) {
            data.publishedAt = new Date().toISOString()
          }
          return data
        },
      },
      mcp: {
        tools: {
          create: true,
          update: true,
          delete: true,
        },
        customTools: [
          {
            name: 'publishPost',
            scopes: ['mcp:write'],
            description: 'Publish a draft post and set publishedAt timestamp',
            inputSchema: z.object({
              postId: z.string(),
            }),
            handler: async ({ input, context }) => {
              const post = await context.db.Post.update({
                where: { id: input.postId },
                data: {
                  status: 'published',
                  publishedAt: new Date().toISOString(),
                },
              })

              if (!post) {
                return {
                  error: 'Failed to publish post. Access denied or post not found.',
                }
              }

              return {
                success: true,
                message: `Post "${post.title}" published successfully`,
                post,
              }
            },
          },
          {
            name: 'unpublishPost',
            scopes: ['mcp:write'],
            description: 'Unpublish a post and clear publishedAt timestamp',
            inputSchema: z.object({
              postId: z.string(),
            }),
            handler: async ({ input, context }) => {
              const post = await context.db.Post.update({
                where: { id: input.postId },
                data: {
                  status: 'draft',
                  publishedAt: null,
                },
              })

              if (!post) {
                return {
                  error: 'Failed to unpublish post. Access denied or post not found.',
                }
              }

              return {
                success: true,
                message: `Post "${post.title}" unpublished successfully`,
                post,
              }
            },
          },
        ],
      },
    }),
  },

  ui: {
    basePath: '/admin',
  },
})
