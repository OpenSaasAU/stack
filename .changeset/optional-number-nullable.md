---
'@opensaas/stack-core': patch
---

An empty optional `integer()`, `decimal()` or `bigInt()` field no longer blocks saving in the admin with "is required", and clearing one stores `null`.
