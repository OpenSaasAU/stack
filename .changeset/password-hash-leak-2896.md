---
'@opensaas/stack-core': patch
---

Logging, spreading or cloning a row with a `password()` field no longer exposes the hash. Converting the value to a string still returns it.
