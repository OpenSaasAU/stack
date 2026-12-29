---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
'create-opensaas-app': patch
---

Correct the access control guide: a field's `read` rule can ask past the session with `elevate(context)`, so it may safely grant when a related row is absent
