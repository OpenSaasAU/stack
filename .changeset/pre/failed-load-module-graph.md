---
'@opensaas/stack-cli': patch
---

`opensaas dev` now watches modules a failed config load had already imported, so fixing a newly imported broken module reloads the config.
