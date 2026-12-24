---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
'create-opensaas-app': patch
---

Editing a cell in place in a relationship table no longer overwrites a change someone made since the cell was opened. The table shows both values and asks which to keep, as the item form does.

A `serverAction` call can opt in too: send what the cell held as `opened`.

```typescript
await context.serverAction({
  listKey: 'Post',
  action: 'updateRelated',
  id,
  field: 'title',
  value: 'New title',
  opened: 'Old title',
})
```

When the stored value differs, nothing is written and the answer is `{ updated: false, error, changed }`.
