---
'@opensaas/stack-core': patch
---

Exhaustive list-member switches now throw on an unknown member kind instead of returning it, and a computed field named in `db.indexes` is refused as storing no column.
