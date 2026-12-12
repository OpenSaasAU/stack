---
'@opensaas/stack-core': patch
---

`createMcpHandlers` snapshots list `mcp.customTools` at creation, so a custom tool added to the config later is neither listed nor callable; the name checks run on that snapshot.
