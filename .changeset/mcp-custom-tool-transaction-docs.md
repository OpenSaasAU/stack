---
'@opensaas/stack-core': patch
---

Document that MCP `customTools` handlers have no `transaction`; writes that must succeed together belong in a Procedure exposed with `expose: ['mcp']`.
