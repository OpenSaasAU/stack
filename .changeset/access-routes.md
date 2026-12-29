---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
---

`opensaas graph access` says how each person reaches a list

A `filter` answer now carries `routes`: the lists from the person to the rows, step by step, read from the filter.

A rule that loads ids from the database shows no route, so declare it beside the rule. It never decides access:

```typescript
import { withRoutes } from '@opensaas/stack-core'

query: withRoutes(
  async ({ session, context }) => ({ postId: { in: await myPostIds(session, context) } }),
  ({ session }) => (session ? [{ post: { some: { authorId: { equals: session.userId } } } }] : []),
)
```

`checkRoutes(context, 'Comment')` from `@opensaas/stack-core/testing` fails when the declared routes and the real rule disagree.
