---
'@opensaas/stack-core': minor
---

A field's access can set `evaluateCreateWhenOmitted: true` so its `create` rule also runs when a non-sudo create writes the row without that field, and a denial refuses the create. This lets a rule require a field, such as an owner `connect`, rather than only constrain its value:

```ts
user: relationship({
  ref: 'User',
  access: { create: connectsSessionUser, evaluateCreateWhenOmitted: true },
})
```
