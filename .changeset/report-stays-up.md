---
'@opensaas/stack-ui': patch
---

A bulk delete that empties the last page of a list keeps its "N of M deleted" report

The server answers with an earlier page when the page in the URL no longer exists, and the list took that for the person moving to another page, so the report vanished as the table refreshed. `ListViewClient` takes an optional `requestedPage`, the page the URL asks for, and clears the report only when that changes. `AdminUI` passes it for you.
