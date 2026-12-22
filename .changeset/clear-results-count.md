---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
---

Say when a bulk or row action changed fewer records than asked

A bulk delete that removes nothing, or only some rows, now says so and shows as a warning. A `bulkActions` or `rowActions` handler can return `changed` to get the same:

```typescript
handler: async ({ ids, context }) => {
  let changed = 0
  for (const id of ids) {
    if (await context.db.Post.update({ where: { id }, data: { status: 'published' } })) changed++
  }
  return { message: `Published ${changed} of ${ids.length}`, changed }
}
```
