---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
---

Add `ui.itemView.fieldMode: 'hidden'` to every field, which leaves the field off the admin item (edit) page and out of what that page sends the browser

Use it for a field that is too large or too internal to render, without denying anyone read access to it:

```typescript
fields: {
  nodes: json({ ui: { itemView: { fieldMode: 'hidden' } } }),
}
```

The value never reaches the browser on the item page. The create form and list tables are unchanged, and `context.db`, MCP and procedures still return the field to every session its `access.read` allows.
