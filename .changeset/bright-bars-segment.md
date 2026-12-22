---
'@opensaas/stack-core': minor
'@opensaas/stack-ui': minor
---

Render `select({ ui: { displayMode: 'segmented-control' } })` as a segmented control

It rendered the dropdown before. `relationship`'s `ui.displayMode` no longer accepts `'cards'`, which never did anything: delete it.
