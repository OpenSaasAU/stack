---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
'opensaas-stack-docs': patch
---

The admin form no longer overwrites a change someone else saved while you had the record open. It shows your value beside the saved one for each field you both changed, and you pick which to keep.

`context.serverAction`'s `update` takes an optional `opened`, the values the form held when it opened, and answers with `changed` instead of writing when one of them is stored differently now. `context.db` and MCP writes are unchanged.
