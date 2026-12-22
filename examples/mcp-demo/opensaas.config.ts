import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import { mcp } from '@opensaas/stack-auth/plugins'
import { jwt } from 'better-auth/plugins'
import type { AccessControl, Session } from '@opensaas/stack-core'
import { z } from 'zod'

const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
}

const isAuthor: AccessControl = ({ session }) => {
  if (!session) return false
  return { authorId: { equals: session.userId } }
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
      hooks: {
        resolveInput: async ({ operation, resolvedData, item, context }) => {
          const data = { ...resolvedData }
          if (operation === 'create' && context.session?.userId) {
            data.author = { connect: { id: context.session.userId } }
          }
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
