---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

Elevate inside a hook, tell a write's hooks something, and find access rules that throw

`elevate(context)` bypasses access for the context a hook or an access rule was handed. It stays in the write's transaction, so it sees uncommitted rows and rolls back with the caller. It replaces `context.sudo()`, which hooks no longer have:

```typescript
import { elevate } from '@opensaas/stack-core'

validate: async (args) => {
  if (args.operation !== 'delete') return
  const task = await elevate(args.context)
    .db.Task.where({ project: { some: { id: { equals: args.item.id } } } })
    .first()
  if (task !== null) args.addValidationError('This project still has tasks')
}
```

A list can declare what a write may tell its own hooks. Every hook of that write reads it from `args.hookContext`; it is never stored, and MCP tools refuse it:

```typescript
Enrolment: list({
  hookContext: { dispatchedByCaller: 'boolean' },
  // …
})

await context.db.Enrolment.update({ where, data, hookContext: { dispatchedByCaller: true } })
```

A test that calls a hook directly now passes `hookContext: {}`.

`refusedReads(context)` from `@opensaas/stack-core/testing` reads every list and relation as one session and returns the reads whose access rules throw.
