import { config, list } from '@opensaas/stack-core'
import { text, relationship, select, timestamp } from '@opensaas/stack-core/fields'
import { authPlugin } from '@opensaas/stack-auth'
import { mcp } from '@opensaas/stack-auth/plugins'
import { jwt } from 'better-auth/plugins'
import type { AccessControl, Session } from '@opensaas/stack-core'
import { z } from 'zod'

/**
 * Access control helpers
 */

// Check if user is signed in. Typed by its parameter (`Parameters<AccessControl>[0]`)
// rather than as a whole `: AccessControl`, with an explicit `boolean` return: this
// helper is reused for both operation-level access (list-level `create`) and
// field-level access (per-field `create`), and only the former accepts a Prisma
// filter — field access is a per-field visibility decision, not a row filter. Since
// this helper never returns a filter, pinning its return type to `boolean` keeps it
// valid at both call sites.
const isSignedIn = ({ session }: Parameters<AccessControl>[0]): boolean => {
  return !!session
}

// Check if user is the author of a post. Scopes ROWS, so it stays `AccessControl`
// (filter-returning) and is used only at the operation level below — field-level
// access cannot honour a filter, see the per-field `access` checks on Post's fields,
// which compare `item.authorId` directly and return a `boolean`.
const isAuthor: AccessControl = ({ session }) => {
  if (!session) return false
  return { authorId: { equals: session.userId } }
}

/**
 * OpenSaas Configuration with MCP enabled
 *
 * Uses authPlugin with Better Auth MCP plugin for authentication
 */
function isSessionUserOrCleared(value: unknown, userId: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof userId !== 'string') return false
  if (value === userId) return true
  if (typeof value !== 'object' || !('connect' in value)) return false
  const target = value.connect
  return typeof target === 'object' && target !== null && 'id' in target && target.id === userId
}

// Not `write: 'hooks'`: the admin relationship table's pre-linked create and disconnect
// (ADR-0018) write this edge as caller input, so the rule must allow the session's own id.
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
        // better-auth 1.7's mcp() is built on the OAuth Provider, which
        // issues JWT-based access tokens and requires better-auth's own
        // jwt() plugin registered alongside it.
        jwt(),
        mcp({
          loginPage: '/sign-in',
          consentPage: '/consent',
          allowDynamicClientRegistration: true,
          allowUnauthenticatedClientRegistration: true,
          scopes: ['openid', 'profile', 'email', 'mcp:read', 'mcp:write'],
          // RFC 8707/9728 canonical resource identifier — must match the
          // `mcp.basePath` below. HTTP is accepted only on loopback hosts.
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

      // The User list ships closed by default (ADR-0013) — grant access
      // explicitly. Signed-in users can browse the directory; only the
      // account owner can update or delete their own record.
      //
      // Operation-level `update` is a whole-row decision — it says who may
      // update this row, not which columns. `emailVerified` is already
      // write-denied unconditionally (better-auth marks it `input: false`;
      // ADR-0073), so the owner rule above can't be used to self-verify. But
      // `email` carries no such seeded deny, so it needs its own: changing an
      // address must go through better-auth's own verified change-email
      // flow, never a direct `context.db` write (issue #1618).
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

  // Enable MCP server with Better Auth OAuth
  mcp: {
    enabled: true,
    basePath: '/api/mcp',
    auth: {
      type: 'better-auth',
      loginPage: '/sign-in',
      scopes: ['openid', 'profile', 'email', 'mcp:read', 'mcp:write'],
    },
    // Tokens need mcp:read to query and mcp:write to create/update/delete.
    // Omit `scopes` and no scope is enforced.
    scopes: { read: 'mcp:read', write: 'mcp:write' },
    // Query tools are on for every list by default. Generated create, update
    // and delete tools stay off until a list enables each one (see Post below).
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
            // Field-level access is a boolean-only visibility check (it cannot
            // scope rows like `isAuthor`'s filter does at the operation level
            // above), so this compares `item.authorId` directly. The `!` is
            // deliberate: the admin UI's inline-edit affordance check calls
            // field-level `update` rules without an `item` (it's deciding
            // whether to show the affordance per column, not per row) and
            // treats a throw there as "potentially writable, let the real
            // per-row check at commit time decide" — dereferencing `item`
            // un-guarded is what makes that fallback trigger correctly.
            update: ({ session, item }) => !!session && session.userId === item!.authorId,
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
            update: ({ session, item }) => !!session && session.userId === item!.authorId,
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
          // Non-authenticated users can only see published posts
          query: ({ session }) => {
            if (!session) {
              return { status: { equals: 'published' } }
            }
            return true
          },
          // Must be signed in to create
          create: isSignedIn,
          // Only author can update
          update: isAuthor,
          // Only author can delete
          delete: isAuthor,
        },
      },
      hooks: {
        // Auto-set publishedAt when status changes to published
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
      // Post opts in to each generated write tool; no other list exposes one.
      mcp: {
        tools: {
          create: true,
          update: true,
          delete: true,
        },
        // Add custom MCP tool for publishing posts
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
