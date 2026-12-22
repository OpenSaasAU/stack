---
'@opensaas/stack-core': minor
'opensaas-stack-docs': patch
---

A procedure can declare `accessOverrides`, so it can do what its caller generally may not without `sudo()`

```typescript
export const acceptQuote = procedure({
  // ...
  accessOverrides: {
    Invoice: {
      create: ({ session, inputData }) =>
        session?.accountId != null && inputData.accountId === session.accountId,
    },
  },
})
```

Each rule replaces the list's own for that procedure's `context.db` calls, transactions included. Rules you do not name stay as they are, field access still applies, and hooks keep the normal rules.
