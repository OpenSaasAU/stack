---
'@opensaas/stack-core': patch
---

Including a list with more than 50 columns in an `all()` or `first()` read now fails with `ColumnLimitExceeded`, naming the list and the limit, instead of the generic database error.
