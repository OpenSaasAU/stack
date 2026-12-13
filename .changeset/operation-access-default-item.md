---
'@opensaas/stack-core': patch
---

`OperationAccess` now defaults its item type to `Record<string, unknown>` instead of `any`, matching `AccessControl`.
