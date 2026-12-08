---
'@opensaas/stack-core': minor
---

Narrow `FieldAccess` `create` and `update` slots to their own single-operation args, so a field `update` rule sees `item` as present with no `item!`. `FieldAccessRuleArgs<'read' | 'update'>` is exported for shared helpers.
