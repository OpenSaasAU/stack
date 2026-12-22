---
'@opensaas/stack-core': patch
---

A list with `db.idField: 'cuid'` now reads, updates and deletes rows whose existing text id is not cuid-shaped, such as better-auth's 32-character ids. They were treated as missing.
