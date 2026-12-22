# A list says who owns its rows, and the stack writes the rules

Status: accepted

`ownedBy: 'author'` on a list names the to-one relationship that says whose row it is. `list()` expands it into the ordinary slots: `query`, `update` and `delete` rules scoped to `session.userId`, a signed-in `create` rule, a `resolveInput` step that fills the owner in on a create, and `create` and `update` rules on the owner field that refuse naming anyone else. A rule the application writes replaces that one slot. `ownRows(field)` exports the scoping rule for building a wider one.

## Context

Every app that has users wrote about 20 lines for this in three places: the operation rules, a create hook, and a guard on the relationship. Leaving out the guard still looks right in use, because the hook sets the author on create, and lets a user hand a row to somebody else or, without the hook, write one in their name. The starters, the examples and the docs each carried their own copy, and some copies lacked the guard (#2904).

## Considered options

- **A list option that `list()` expands (chosen).** One line, checked against the list's own fields by its type, and nothing new for the engine, the Admin UI or MCP to learn: they see rules and hooks.
- **A helper returning pieces to spread into `access`, `hooks` and the field.** Rejected: spreading two of the three compiles, which is the mistake this removes.
- **An engine-level owner check beside operation access.** Rejected: a second place that decides access.
- **ANDing the owner rule with the application's.** Rejected: a public `query` on an owned list is the common case, and a rule that only narrows cannot say it.

## Consequences

- The owner is filled in before the list's own `resolveInput`, which therefore sees it. A create that carries `null` for the owner is filled in too, because the Admin UI sends `null` for an empty relationship.
- Clearing the owner on update stays allowed on a nullable relationship. `db.isNullable: false` refuses it, and the generated create type still lets a caller leave the owner out.
- `sudo()` skips the rules, and an owner it names on a create is kept.
- An `ownedBy` naming no field, or one that is not a to-one relationship, throws when the list is defined. One on the side of a one-to-one without the foreign key is refused by `opensaas generate`, because only the whole config shows it.
- Ids are compared as text, so a session carrying `'7'` owns integer row 7.

## Checked by

The rules and their checks are listed under ADR-0104 in [rule-coverage.md](rule-coverage.md).
