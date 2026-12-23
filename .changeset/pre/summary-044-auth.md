---
'@opensaas/stack-auth': minor
---

Auth runs on 0.44's contract and Unsafe surface. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

**Breaking**

- Better-auth reaches the database through a stack-authored Auth adapter, so there is no better-auth Prisma adapter and no second client. Sign-up commits as one transaction.
- The Auth lists are derived from better-auth's own table definitions, and the `better-auth` peer floor is `^1.7.0`.
- MCP OAuth uses the `mcp()` plugin from the optional `@better-auth/mcp` peer alongside `jwt()`.
- `context.db` can no longer write the credential fields, the user of a session or account, or `User.email`, `User.phoneNumber` and `User.username`. Change them through better-auth's own flows, or reopen one with `authPlugin({ fieldAccess })`.
- A password reset revokes the user's other sessions. Set `betterAuthOptions.emailAndPassword.revokeSessionsOnPasswordReset: false` in `authPlugin` to keep them.
- `extendUserList.fields` refuses to redeclare `email`, `name`, `image` or `emailVerified`.

**New**

- `signOutAndConfirm` reports a sign-out that failed and keeps the user signed in, so they can retry.
- `postAuthEndpoint` runs a server action's sign-in, sign-up or password reset through better-auth's rate limits.
- A sign-in started by an MCP client resumes its authorization afterwards.
