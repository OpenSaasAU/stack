---
'@opensaas/stack-core': patch
---

A procedure's database error other than a unique violation or a serialization failure is now `INTERNAL` (500) and redacted instead of `CONFLICT` (409). It is still reported to `onUnexpectedError` with the procedure's name.
