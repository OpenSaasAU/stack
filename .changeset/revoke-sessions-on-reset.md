---
'@opensaas/stack-auth': minor
---

A password reset now revokes the user's existing sessions, so a stolen session stops working once the password changes. An app that wants to keep them opts out:

```typescript
authPlugin({
  passwordReset: { enabled: true },
  betterAuthOptions: { emailAndPassword: { enabled: true, revokeSessionsOnPasswordReset: false } },
})
```
