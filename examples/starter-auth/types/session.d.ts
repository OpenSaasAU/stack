import '@opensaas/stack-core'

declare module '@opensaas/stack-core' {
  interface Session {
    userId?: string

    email?: string

    name?: string
  }
}
