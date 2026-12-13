import { createAuth, getSessionFromAuth } from '@opensaas/stack-auth/server'
import type { NormalizedAuthConfig } from '@opensaas/stack-auth'
import { getPluginData } from '@opensaas/stack-core'
import type { Session } from '@opensaas/stack-core'
import config from '../opensaas.config'
import { headers } from 'next/headers'
import { rawOpensaasContext } from '@/.opensaas/context'

export const auth = createAuth(config, rawOpensaasContext)

export async function getSessionFromHeaders(requestHeaders: Headers): Promise<Session | null> {
  const resolvedConfig = await config
  const authConfig = getPluginData<NormalizedAuthConfig>(resolvedConfig, 'auth')
  const sessionFields = authConfig?.sessionFields ?? ['userId', 'email', 'name']
  return getSessionFromAuth(auth, sessionFields, requestHeaders)
}

export async function getSession(): Promise<Session | null> {
  return getSessionFromHeaders(await headers())
}

export async function getBetterAuthSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  })
  return session
}

export const GET = auth.handler
export const POST = auth.handler
