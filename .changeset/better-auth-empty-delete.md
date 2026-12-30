---
'@opensaas/stack-auth': patch
---

The auth adapter still throws `AuthWhereError` for a `delete` with an empty `where` on better-auth 1.7.32, which now ignores that call without an error
