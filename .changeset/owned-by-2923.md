---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'opensaas-stack-docs': patch
---

Add `ownedBy` to `list()`: name the relationship that says whose row it is, and each user sees and changes only their own.

```typescript
Post: list({
  ownedBy: 'author',
  fields: { title: text(), author: relationship({ ref: 'User.posts' }) },
  access: { operation: { query: () => true } },
})
```

New rows belong to the signed-in user, and naming someone else is refused. A rule you write replaces that slot only. `ownRows('author')` is the same filter, for a wider rule such as "the author or an admin".
