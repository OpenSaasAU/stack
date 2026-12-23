---
'@opensaas/stack-core': patch
---

An MCP tool's advertised `outputSchema` no longer forbids unnamed keys, so adding an output field doesn't break clients holding an older tool list.
