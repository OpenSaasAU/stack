---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
---

Add `ui.itemView.fieldMode: 'read'`, and leave out related tables a session can never query

Use it for a field a hook, a default or `ownedBy` fills in. The item page shows its value with no control, and the create form leaves it out:

```typescript
author: relationship({ ref: 'User.posts', ui: { itemView: { fieldMode: 'read' } } })
```

An item page no longer shows a table for a related list whose `query` rule always refuses the session.
