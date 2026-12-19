---
'@opensaas/stack-core': patch
---

`context.serverAction` answers malformed input with `Access denied` instead of throwing, and a bulk delete or bulk action takes at most `BULK_ACTION_ID_LIMIT` (1,000) string ids.
