---
'@opensaas/stack-core': patch
---

A write that fails validation, including in an app's own `validate` hook, now refuses a key the session may not write exactly as it refuses an unknown key. The refusal runs once in the write pipeline.
