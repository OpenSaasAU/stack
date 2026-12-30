import type { Auth, BetterAuthOptions } from 'better-auth'

export let auth: Auth<BetterAuthOptions> | undefined

export function setAuth(instance: Auth<BetterAuthOptions>): void {
  auth = instance
}
