---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
---

Admin no longer reveals field names the session can never read: `ui.itemView` stays on the server, an unreadable relationship's foreign key leaves the edit form, and a denied field, an unknown field, a query-denied list and an unknown list each get the same answer from the admin's actions (#2503)
