import type { BetterAuthPlugin } from 'better-auth'
import type { jwt } from 'better-auth/plugins'
import { createAuthMiddleware, isAPIError } from 'better-auth/api'

const SHARED_CACHE_SECONDS = 30 * 60
const CACHE_CONTROL = `public, max-age=0, s-maxage=${SHARED_CACHE_SECONDS}`

type JwtPlugin = ReturnType<typeof jwt>

function isJwtPlugin(plugin: BetterAuthPlugin): plugin is JwtPlugin {
  return plugin.id === 'jwt'
}

export function publicKeyCache(plugins: readonly BetterAuthPlugin[]): BetterAuthPlugin[] {
  const keys = plugins.find(isJwtPlugin)
  if (!keys || keys.options?.jwks?.rotationInterval) return []

  const jwksPath = keys.options?.jwks?.jwksPath ?? '/jwks'

  return [
    {
      id: 'opensaas-public-key-cache',
      hooks: {
        after: [
          {
            matcher: ({ path }) => path === jwksPath,
            handler: createAuthMiddleware(async (ctx) => {
              if (!isAPIError(ctx.context.returned)) ctx.setHeader('cache-control', CACHE_CONTROL)
            }),
          },
        ],
      },
    },
  ]
}
