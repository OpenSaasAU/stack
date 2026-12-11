---
'@opensaas/stack-core': minor
---

Add `mcp.instructions`, returned as `instructions` in the MCP `initialize` result so a connecting agent knows how to use the server.

```ts
config({ mcp: { enabled: true, instructions: 'Call list tools before writing.' } })
```
