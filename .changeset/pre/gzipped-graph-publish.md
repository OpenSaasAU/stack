---
'@opensaas/stack-cli': minor
'create-opensaas-app': patch
---

`opensaas graph publish` now sends the graph it was given, and gzips the body.

`GraphPublishPayload` gains `graph: { version: 1, nodes, edges }`, in the shape `opensaas graph index` writes, with every edge whose `resolution` is `package` or `builtin` left out. Each edge keeps its imported `names`. The body is sent with `Content-Encoding: gzip`, so the results store must accept a gzipped body before you upgrade:

```json
{
  "repository": "owner/name",
  "commit": "<sha>",
  "patterns": [],
  "graph": { "version": 1, "nodes": [], "edges": [] }
}
```
