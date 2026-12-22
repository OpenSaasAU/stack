---
'@opensaas/stack-core': minor
'opensaas-stack-docs': patch
---

A list's `create` rule receives `inputData`, so it can compare the new row with the session

```typescript
access: {
  operation: {
    create: ({ session, inputData }) =>
      session?.userId != null && inputData.authorId === session.userId,
  },
}
```

A to-one relationship is always under its foreign key, whether the caller wrote `authorId` or `author: { connect: { id } }`. The rule runs before defaults and hooks. Existing rules need no change; code that calls `checkCreateAccess` directly must now pass `inputData`.
