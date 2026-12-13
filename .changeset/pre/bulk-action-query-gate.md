---
'@opensaas/stack-core': patch
---

A bulk action is now refused, with the generic denial and no handler call, for a session denied the list's `query` access, even when the action has no `hasAccess`.
