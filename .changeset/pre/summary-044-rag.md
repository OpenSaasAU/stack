---
'@opensaas/stack-rag': minor
---

RAG runs on 0.44's contract. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

**Breaking**

- `embedding()` is a native pgvector column with its index and distance function, searched with the `nearest()` terminal. The JSON, SQLite VSS and pgvector storage backends are gone.
- `storage`, `chunking` and `buildTime` are no longer `ragPlugin` options. Store each chunk of a long document as its own row.
- `ragPlugin` declares the pgvector Extension pack itself, so the application never does.

**New**

- `gatewayEmbeddings` embeds through the Vercel AI Gateway.
- Embeddings are written with `writePluginOwnedField`, which runs no hook and skips a write whose source text has changed since it was embedded.
- A search the session may not run is refused before it pays for an embedding, and MCP results leave embeddings out unless asked.
- Sentence chunking keeps text after the last full stop.
