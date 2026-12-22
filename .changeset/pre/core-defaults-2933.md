---
'@opensaas/stack-core': minor
'@opensaas/stack-cli': minor
'@opensaas/stack-auth': minor
'@opensaas/stack-rag': minor
'@opensaas/stack-ui': minor
---

Defaults no longer surprise a create, and `where` refuses what the engine refuses

- **A `defaultValue` is not a caller write.** A session that may not set a field can now create a row that takes the field's default. Sending the field is still refused. `FieldAccess.allowCreateDefault` did this per field and is removed, so delete it where you set it. To run the rule on an omitted field too, keep `evaluateCreateWhenOmitted: true`. MCP create tools follow the same rule.
- **A nullable `checkbox()` with no `defaultValue` has no default.** `checkbox({ db: { isNullable: true } })` stores `null` when a create leaves it out, not `false`, and the admin shows it as empty. Pass `defaultValue: false` to keep the old behaviour.
- **`{ kind: 'now' }` and automatic `createdAt` default to `clock_timestamp()`.** Rows created in one transaction get increasing times. With `now()` they all shared the transaction's start time. The next `opensaas db plan` sets the new default on each of these columns and changes no stored value.
- **`where` no longer accepts a `from_<List>_<field>` back-relation in its type.** The engine always refused it. `include` still takes it. Run `opensaas generate` to pick up the change.
