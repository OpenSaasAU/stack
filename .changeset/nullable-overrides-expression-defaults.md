---
'@opensaas/stack-core': patch
---

Generated types keep `null` on nullable `calendarDay()`, `select()` and other overridden fields (#2874), and accept writes to columns whose default is an expression, such as `decimal()` (#2877).
