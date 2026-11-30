---
'@opensaas/stack-ui': patch
---

Create forms start from each field's scalar `defaultValue` (so a checkbox default and a defaulted number or select show what will be saved), and emptying a non-nullable number field reports "<Field> is required" instead of "The database refused this operation".
