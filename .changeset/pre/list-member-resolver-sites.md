---
'@opensaas/stack-core': patch
'@opensaas/stack-ui': patch
'@opensaas/stack-storage': patch
'@opensaas/stack-cli': patch
---

The admin, storage's reference check and the type generator read foreign-key names, part columns and singleton status from the List member resolver, and a list with no `fields` no longer throws while its members are walked.
