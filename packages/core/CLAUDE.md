# @opensaas/stack-core

The config DSL, the access control engine, hooks, field builders, contract derivation, the Dev database and the test harness. The root `CLAUDE.md` holds the rules for using all of these; this file is for changing them.

## Where to look

| Task touches                                                                  | Read                                                                               |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| What each entry point holds                                                   | `docs/content/reference/core.md`                                                   |
| Reads, writes, transactions, row locks, `sudo`, `withSession`, server actions | `docs/content/reference/context-api.md`, `docs/topics/reading-and-writing-data.md` |
| Field visibility, `select` widening, `needs`, computed fields                 | `docs/content/reference/fields-api.md`, `docs/topics/hooks-and-computed-fields.md` |
| Access rules, the Session vocabulary, `ownedBy`                               | `docs/topics/access-rules.md`                                                      |
| Write Pipeline order and transaction boundaries                               | `docs/content/concepts/hooks.md`, `docs/topics/hooks-and-computed-fields.md`       |
| MCP, procedures and their hosts, the Actor                                    | `docs/topics/mcp-and-procedures.md`                                                |
| Contract derivation and generated types                                       | `docs/topics/what-generate-writes.md`                                              |
| A field value JSON can't carry, such as `bigint`                              | `docs/topics/files-search-and-field-formats.md`                                    |
| Dev database, Test context                                                    | ADR-0057, 0063                                                                     |

## Map of `src/`

- `config/`: types, builders, the plugin engine. `validation/`: what `generate` refuses.
- `fields/`: the builders. `contract/`: derives the contract the CLI renders.
- `access/`: rule evaluation, `actor.ts`, field rules, the guarded `item` a rule runs on.
- `secured/`: the composed read. `lower.ts` turns the Where vocabulary into ORM predicates, `select.ts` widens and strips, `field-visibility.ts` is the post-query pass.
- `context/`: `getContext`, `write-pipeline.ts`, transactions, server actions.
- `procedures/`, `mcp/`: the hosts. `db/`, `testing/`: the Dev database and the Test context.
- `scenarios/`: scenario tables.

## Rules

### The engine

- **Field Visibility is the boundary.** Everything before the query is an optimisation: missing it costs time, never a leak.
- **Lowering is total or throws.** A key or operator outside the Where vocabulary is refused, never dropped, so a predicate can only narrow.
- **A method exists only where the engine can scope it.** There is no `upsert`, `groupBy`, bulk write or stream on purpose.
- **Do not merge an access filter into a caller's `where`.** It travels as a second predicate, and into every include. `checkAccess` and `mergeFilters` are exported so no other package copies them.
- **Every query carries an origin.** A client built by hand installs `originTripwire`, or its statements throw `UnmarkedQueryError`.
- **`ormHandle` and `unsafe` are different things.** `ormHandle` is the engine's own client on `AccessContext` and enforces nothing. `unsafe` is the application's bypass on `StackContext`.
- **`AccessContext` has no `sudo()`.** A self-referential method there broke type checking downstream, so a hook or a rule calls `elevate(context)` and a plugin's `runtime(context, sudo)` receives it as a second argument.
- **A hook's `context.db` runs on the write's own transaction**; `beforeTransaction` and `afterTransaction` run on the base client.
- **Only a host mints an actor.** `sealSession` drops any other. Never export the constructors.

### Errors

- Driver errors become `DatabaseError` subclasses with a message the stack wrote. The driver's text names columns and constraints, so it stays on `cause`.
- `isClientSafeError` decides what reaches a browser or an agent: `ValidationError`, `DatabaseError` and the engine's refusals verbatim, anything else logged and replaced.
- A refusal that would reveal a denied field exists uses the message an unknown field gets.

### Fields

- A field describes itself: `getZodSchema`, `getContractField`, `outputType`, `inputType`. No generator or validator switches on `type`.
- A field with several columns also needs `splitColumns` and `assembleColumns`. A field with `getVectorColumn` is searchable.
- A virtual field needs `type` and a `resolveOutput` hook.
- A new `ListMcpConfig`, `McpToolsConfig` or `McpScopesConfig` key needs a merge rule in `config/merge-list-mcp.ts`, or it does not compile.

### Entry points

- `/internal` has no semver promise and is for `@opensaas/*` packages and generated code only.
- `/client-safe` and `/procedures/client` reach nothing server-side; `pnpm check:client-server-graph` holds them to it.
- `/scenarios` imports nothing but Node builtins, so a tool can read a table without starting an app. A store keeps its fingerprints, so the bytes they hash must not change.
- `Session` stays on the root, because apps augment it with `declare module '@opensaas/stack-core'`.

## Tests

- Use `createTestContext`, which runs the real engine on PGlite. There is no mock of `context.db`.
- `createPlanRecorder()` checks the built query. Never assert SQL text.
- PGlite runs one transaction at a time, so a lock or race test needs `DATABASE_URL`.
- `src/access`, `src/context` and `src/validation` have per-file coverage limits. Check a new file with `vitest --run --coverage`.
