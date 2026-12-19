---
'@opensaas/stack-core': patch
---

MCP query tools accept `{ not: { equals: value } }` and `{ not: { in: [...] } }` in a `where`, alongside the flat `{ not: value }`.
