---
'@opensaas/stack-ui': minor
---

The Relationship table resolves inline edit and removal per row

A cell is editable only on rows the related list's row-dependent `update` rule allows, and the remove/disconnect control follows each row's `delete` (or `update`) answer. The answers come from one batched stored-row read per render, so the table and the edit form no longer disagree.
