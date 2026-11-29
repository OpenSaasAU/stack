---
'@opensaas/stack-core': patch
---

A `db.indexNaming: 'prisma7'` name collision on a foreign key now names a remedy that works (a shorter `db.map`, or renaming a relationship field) instead of `db.indexes`.
