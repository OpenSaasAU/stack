---
'@opensaas/stack-cli': patch
---

`opensaas graph publish --rules` now sends a repo-wide rule with an empty `appliesTo` instead of dropping it, so a store can still find it by its text. The printed line now starts `No files listed for` instead of `Left out`.
