---
'@opensaas/stack-core': patch
---

`TransactionRolledBackError` now says whether a failed write or a nested `transaction()` callback's own throw rolled the transaction back, and carries that as `origin`.
