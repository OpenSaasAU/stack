---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
'create-opensaas-app': patch
---

Correct the hooks guide: transaction-boundary hooks run for the one list a write names, since nested writes no longer exist, and a field the caller may not write throws a `ValidationError` instead of answering `null`
