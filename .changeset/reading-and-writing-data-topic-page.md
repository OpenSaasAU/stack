---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
'create-opensaas-app': patch
---

Correct the row lock documentation: a row read with `.forUpdate()` carries its current values, so a capacity check can use the locked row
