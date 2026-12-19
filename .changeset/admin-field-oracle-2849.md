---
'@opensaas/stack-core': patch
---

A type-invalid value for a field the session may not write is now refused as that field, not reported as a validation error. `relationshipOptions` answers a field the session can never read as it answers an unknown one.
