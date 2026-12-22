---
'@opensaas/stack-core': patch
'@opensaas/stack-cli': patch
'@opensaas/stack-storage': patch
---

`db.indexFilename` is refused at generate on a column that is not `jsonb`, and `opensaas dev` prints config warnings when it holds a change back at start.
A duplicate value names its fields in the log when the database gives no constraint name, and a blocked delete no longer derives the contract each time.
