---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
---

The admin UI reads foreign-key ownership, including the `invalid` reason, from core's list-member resolver instead of deciding it itself (#2850)
