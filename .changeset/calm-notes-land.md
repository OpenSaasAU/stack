---
'@opensaas/stack-core': patch
'@opensaas/stack-storage': patch
---

Report a `UsageError` thrown in a procedure to `onUnexpectedError`, and keep it a `UsageError` when an upload throws it
