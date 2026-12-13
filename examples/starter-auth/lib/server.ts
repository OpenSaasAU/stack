import { createProcedureHandler, createServerCaller } from '@opensaas/stack-core/procedures'
import { config, getContext } from '@/.opensaas/context'
import { getSession, getSessionFromHeaders } from '@/lib/auth'
import { procedures } from '@/lib/procedures'

const resolvedConfig = await config

function appOrigin(): string {
  const configured = process.env.BETTER_AUTH_URL
  if (configured) return configured
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    console.warn(
      'BETTER_AUTH_URL is not set. The build continues, but the app will refuse to start without it: set it to the public origin of this app (https://app.example.com) at runtime.',
    )
    return 'http://localhost:3000'
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      "BETTER_AUTH_URL is not set. Set it to this app's public origin (https://app.example.com): the procedure host accepts cookie requests only from that origin.",
    )
  }
  return 'http://localhost:3000'
}

const server = createServerCaller({
  procedures,
  config: resolvedConfig,
  getContext,
  getSession,
})

export const callProcedure = server.call

export const getServerContext = server.context

export const handleProcedureRequest = createProcedureHandler({
  procedures,
  config: resolvedConfig,
  getContext,
  getSession: (request) => getSessionFromHeaders(request.headers),
  allowedOrigins: [appOrigin()],
})
