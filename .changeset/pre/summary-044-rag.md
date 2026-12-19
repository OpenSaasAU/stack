---
'@opensaas/stack-rag': minor
---

RAG runs on 0.44's contract. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

- `embedding()` is a native pgvector column with its index and distance function, searched with the `nearest()` terminal.
- `ragPlugin` declares the pgvector Extension pack itself, so the application never does.
- Embeddings are written with `writePluginOwnedField`, which runs no hook and skips a write whose source text has changed since it was embedded.
