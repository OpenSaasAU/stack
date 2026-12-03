---
'@opensaas/stack-cli': patch
---

`opensaas dev` now refuses to boot when another loop is already running in the project under the `DATABASE_URL` escape, naming the first loop's pid.
