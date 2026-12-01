---
'@opensaas/stack-core': patch
---

Including a list with more than 50 columns now fails with `ColumnLimitExceeded`, naming the list and the limit, instead of the generic database error.
