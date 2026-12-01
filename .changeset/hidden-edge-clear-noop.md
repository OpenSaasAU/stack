---
'@opensaas/stack-core': patch
---

Writing `null` to a to-one edge whose target the session cannot query is now a silent no-op, so writing a read row back no longer clears an edge the session could not see.
