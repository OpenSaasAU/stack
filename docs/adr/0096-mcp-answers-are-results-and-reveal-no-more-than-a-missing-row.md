# MCP answers are results, and reveal no more than a missing row

Status: accepted

These were comments in `packages/core/src/mcp/` until ADR-0088. ADR-0053 covers the per-session vocabulary.

- **Failures are results.** The calling model must see a denial, an engine error or an input error to correct its request; a JSON-RPC error is for protocol failures.
- **Only framework-authored errors reach the client verbatim**, `DatabaseError` included because its message is stack-authored. Anything else is logged and replaced with a generic message.
- **Malformed ids on update, delete and connect.** Shape is all the boundary can check, and "no such id" and "not yours" must be the same answer.
- **Malformed ids in a query's `where`.** "Matches nothing" would invert to "matches everything" under `NOT`.
- **The create tool's drop rule.** A required field (`isRequired` or `db.isNullable: false`) with a `defaultValue` is no exception, because the default is filled before writable fields are filtered (#1355). A row-dependent create rule cannot be classified ahead of a request, so its tool stays advertised.
- **Count-only relations.** The raw value can carry the relation's rows, so an unrecognised one becomes no rows (#1369).
- **Generated tool names keep the camelCase list key**, unlike the PascalCase secured surface. Assistants have already bound to those names.

## Checked by

From [rule-coverage.md](rule-coverage.md).

- A failed MCP tool call is a successful JSON-RPC response with the failure in its result: `packages/core/src/mcp/handler.test.ts`
- A malformed id answers exactly as a missing row on update, delete and connect: `packages/core/src/context/unholdable-values.test.ts`
- A malformed id in a query's `where` refuses the whole request at any depth: `packages/core/src/mcp/where-id-boundary.test.ts`
- The create tool is dropped when a row-independent rule denies create or a required field is unwritable: `packages/core/src/mcp/handler.test.ts`
- A count-only relation never falls back to rows: `packages/core/src/mcp/handler.test.ts`
