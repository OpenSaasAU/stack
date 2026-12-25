---
'@opensaas/stack-rag': patch
---

The warning for `embedding({ index })` no longer blames the pgvector pack: Prisma 8.0.1 registers index types, and it is the plugin that does not build the index yet.
