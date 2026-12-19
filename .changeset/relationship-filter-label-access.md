---
'@opensaas/stack-core': patch
---

A to-one relationship filter no longer fails the list when the session cannot read the related list's label field: the label text degrades to free text, and `#id` and empty filters still work.
