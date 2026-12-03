---
'@opensaas/stack-core': patch
---

`TransactionRolledBackError`'s message no longer says a failure "was caught" when a write that returned `null` caused the rollback.
