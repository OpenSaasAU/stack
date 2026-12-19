---
'@opensaas/stack-core': patch
---

An MCP query one level down a relation can now select a junction row's foreign-key columns (`projectId`), so the far side of a link is reachable; a foreign key whose relationship field denies the session stays refused.
