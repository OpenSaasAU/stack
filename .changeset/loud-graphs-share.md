---
'@opensaas/stack-cli': minor
---

`opensaas graph publish` sends type-only imports

The published `graph.edges` now holds type-only imports of the repository's own files, each with `typeOnly: true`. Runtime edges carry `typeOnly: false`. A results store must keep `typeOnly`, or it will count these as runtime imports. Pattern results and the files a rule applies to do not change.
