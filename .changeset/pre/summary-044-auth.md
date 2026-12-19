---
'@opensaas/stack-auth': minor
---

Auth runs on 0.44's contract and Unsafe surface. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- Better-auth reaches the database through a stack-authored Auth adapter, so there is no better-auth Prisma adapter and no second client. Sign-up commits as one transaction.
- The Auth lists are derived from better-auth's own table definitions, and the `better-auth` peer floor is `^1.7.0`.
- MCP OAuth uses the `mcp()` plugin from the optional `@better-auth/mcp` peer alongside `jwt()`.
- `revokeSessionsOnPasswordReset` defaults to `true`.
