# MCP answers are results, and reveal no more than a missing row

Status: accepted

These were comments in `packages/core/src/mcp/` until ADR-0088. ADR-0053 covers the per-session vocabulary.

- **Failures are results.** The calling model must see a denial, an engine error or an input error to correct its request; a JSON-RPC error is for protocol failures.
- **Only framework-authored errors reach the client verbatim**, `DatabaseError` included because its message is stack-authored. Anything else is logged and replaced with a generic message.
- **Malformed ids on update, delete and connect.** Shape is all the boundary can check, and "no such id" and "not yours" must be the same answer.
- **Malformed ids in a query's `where`.** "Matches nothing" would invert to "matches everything" under `NOT`.
- **The create tool's drop rule.** A required field (`isRequired` or `db.isNullable: false`) the session may not write drops the tool, unless its `defaultValue` fills it: a default is not a caller write (ADR-0075, #2933). `evaluateCreateWhenOmitted` takes that exception away. A row-dependent create rule cannot be classified ahead of a request, so its tool stays advertised.
- **Count-only relations.** The raw value can carry the relation's rows, so an unrecognised one becomes no rows (#1369).
- **Generated tool names keep the camelCase list key**, unlike the PascalCase secured surface. Assistants have already bound to those names.

## Checked by

5 of this ADR's rules are checked by a test or pattern. The rules and their checks are listed under ADR-0096 in [rule-coverage.md](rule-coverage.md).
