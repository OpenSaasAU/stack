---
'@opensaas/stack-cli': patch
---

`opensaas graph run` prints each `VIOLATION` line at column 0 and hands every pattern the same frozen copy of the graph, so no pattern can change what a later one sees.
