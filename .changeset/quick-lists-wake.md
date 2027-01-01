---
'@opensaas/stack-core': patch
'create-opensaas-app': patch
---

Set up each list on `context.db` when it is first used, so a config with many lists reads and writes faster.
