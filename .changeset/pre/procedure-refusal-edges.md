---
'@opensaas/stack-core': patch
'create-opensaas-app': patch
---

Procedure host refusals: a described `z.json()` is reported at its own path, a recursive union with an enum-keyed record is no longer mistaken for `z.json()`, and a null list in `config` is a `ProcedureHostError`.
