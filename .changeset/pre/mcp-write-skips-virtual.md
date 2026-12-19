---
'@opensaas/stack-core': patch
---

MCP create and update tools no longer advertise virtual fields, so an agent can't set a field the write ignores; naming one is refused like an unknown field.
