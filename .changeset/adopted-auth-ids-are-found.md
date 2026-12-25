---
'@opensaas/stack-auth': patch
---

Fix sign-in for users whose ids better-auth created, when the auth lists use `idField: 'cuid'`.
Every lookup by id missed those users, so social sign-in failed and other sessions ended early.
