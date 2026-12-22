---
'@opensaas/stack-core': minor
---

Name what blocks a delete

A delete refused because other records point at the row now says "This user still has records in Post. Delete or reassign them first." to a session that may query that list, and names no list to any other. An `onDelete: 'restrict'` foreign key no longer reports "The database refused this operation".
