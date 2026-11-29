---
'@opensaas/stack-core': patch
---

A Dev database data directory PGlite cannot open now fails with `DevDatabaseCorruptError`, which says to delete it, instead of a raw wasm stack. The examples' `pnpm clean` no longer deletes `.opensaas/dev-db`.
