---
'@opensaas/stack-core': minor
---

`orderBy` takes a `nulls` placement alongside the direction, so empty values can sort first or last on either direction:

```ts
const posts = await context.db.Post.orderBy({
  publishedAt: { direction: 'desc', nulls: 'last' },
}).all()
```

A plain `'asc'` or `'desc'` keeps PostgreSQL's default, where `NULL` sorts last ascending and first descending.
