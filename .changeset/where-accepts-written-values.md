---
'@opensaas/stack-core': patch
---

`.where()` accepts the value a write accepts, so `{ createdAt: { gte: since.toISOString() } }` type-checks.
