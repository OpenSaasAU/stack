---
'@opensaas/stack-core': minor
---

Add `resolveForeignKeyOwnership` to `@opensaas/stack-core/client-safe`: a non-throwing answer of `owner`, `inverse` or `invalid` (with a reason) for a relationship field. `shouldHaveForeignKey` is built on it and keeps its contract.
