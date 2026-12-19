---
'@opensaas/stack-core': patch
---

The engine calls hooks, `resolveOutput` and field rules through their declared argument types, with no casts. Behaviour is unchanged.
