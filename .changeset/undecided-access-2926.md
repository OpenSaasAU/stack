---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'@opensaas/stack-auth': minor
'opensaas-stack-docs': patch
---

`opensaas generate` stops on three access mistakes it can see in the config, and names the list, the field and the fix:

- a relationship that says whose row it is, which any user could set to someone else
- a field in `sessionFields` that users can change on their own row
- a field made from one with a `read` rule, with no `read` rule itself

A config that generated before can stop here. Add the rule it asks for, or `() => true` where the field is open on purpose.
