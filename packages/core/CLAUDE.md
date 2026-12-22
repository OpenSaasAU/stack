# @opensaas/stack-core

Core stack: the config system, the access control engine, hooks, field builders, contract derivation, the dev database and the test harness.

## Purpose

The foundation of OpenSaas Stack. Defines the config DSL, executes access control, runs hooks, derives the database contract from a config, and owns both database surfaces — the secured `context.db` and the Unsafe surface.

## Entry Points

The package exposes a curated surface across several import paths. Use the narrowest one that fits:

- **`@opensaas/stack-core`** (root) — the everyday consumer surface: `config`, `list`, `getContext`, the naming helpers (`getUrlKey`, `getListKeyFromUrl`), `ValidationError`, `InvalidSessionError` (thrown by `getContext`/`withSession`/`createTestContext` when a session holds `undefined` for one of its own keys), the stack-owned database errors (`DatabaseError`, `SerializationFailure`, `UniqueConstraintViolation`, `isSerializationFailure`, `isUniqueConstraintViolation`), and the config/access types you annotate with (`OpenSaasConfig`, `ListConfig`, `FieldConfig`, `AccessControl`, `FieldAccess`, `Session`, `AccessContext`, `OperationAccess`, `Where`, `OrderBy`).
- **`@opensaas/stack-core/fields`** — field builder functions (`text()`, `integer()`, …) and their config types (`TextField`, `IntegerField`, `DecimalField`, `CalendarDayField`, …). The builders and the types they produce live together here.
- **`@opensaas/stack-core/extend`** — authoring contracts: implement these to build a plugin (`Plugin`, `PluginContext`, `GeneratedFiles`, `writePluginOwnedField`) or a third-party field package (`BaseFieldConfig`, `TypeInfo`, `TypeDescriptor`, `ContractFieldDescriptor`).
- **`@opensaas/stack-core/contract`** — `deriveContract(config)` and the contract data types. Core derives the contract; the CLI renders it.
- **`@opensaas/stack-core/unsafe`** — the `UnsafeSurface` type and its constructors, for a consumer building a context by hand.
- **`@opensaas/stack-core/origin`** — the ambient origin module: `originTripwire` (which every client must install), `withOrigin`, `currentOrigin`, `UnmarkedQueryError`.
- **`@opensaas/stack-core/dev-database`** — `startDevDatabase` and its options, the in-process Postgres `opensaas dev` runs.
- **`@opensaas/stack-core/testing`** — `createTestContext`, `createTestDatabase`, the plan recorder and the `DATABASE_URL` escape helpers.
- **`@opensaas/stack-core/db-client`** — `resolveRuntimeConnection`, which the generated bundle calls to turn `db.client` into the ORM client's connection options. Server-only: it reaches `pg`, so a `'use client'` module never imports it. `@opensaas/stack-core/client` is a deprecated alias of it, removed at the next major (issue #2432).
- **`@opensaas/stack-core/client-safe`** — the pure helpers a `'use client'` module may import: `getUrlKey`, `getListKeyFromUrl`, `resolveListKeyFromUrl` and the filter-query helpers (`parseFilterQuery`, `serializeFilterQuery`, `recordIdFilterToken`, …). The root re-exports the same bindings, but importing the root from a client module pulls the server graph into the bundle, which `next build --webpack` rejects (issue #2430). `pnpm check:client-server-graph` fails when a client module reaches server-only code.
- **`@opensaas/stack-core/mcp`** — MCP runtime handlers.
- **`@opensaas/stack-core/procedures` (in-process)** — `createServerCaller({ procedures, config, getContext, getSession })` (`src/procedures/server.ts`), the in-process host for Next.js server actions and, through `context()`, server components. `call(name, input)` runs the same pipeline as `createProcedureHandler` (`runProcedure`: web exposure by own property, access, input parsing, run, output parsing, declared failures, redaction and `onUnexpectedError`) and resolves to the same result with the same per-procedure code union, with no transport failure. `context()` takes no argument and returns the generated context for the current request's session, for a server component's `context.db` reads. Neither accepts a session: `getSession` takes no argument, is called on every `call` and every `context()` and never cached, and the session it resolves gets a human actor from its own `userId` exactly as the HTTP host's does (`src/procedures/web-session.ts`, shared by both). A name not exposed to `'web'`, unknown or inherited, is `INTERNAL` and reported, never thrown. A framework's control flow (`redirect()`, `notFound()`, the digests `rethrowControlFlow` knows, plus the `isFrameworkControlFlow` of the config the resolved context carries, else of the `config` option, which alone covers a throw from `getSession`) thrown from `getSession`, `access` or `run` is rethrown, after any transaction it left has rolled back; over HTTP the same throw is `INTERNAL`. The name's type is every registry key and does not reflect exposure. The registry is checked at creation like any host's. Declare the registry with `satisfies ProcedureRegistry<Context>`; the caller infers the context from it.
- **`@opensaas/stack-core/procedures`** — `createProcedureBuilder` (which the generated `.opensaas/procedures.ts` binds to the app's `Context`) and `createProcedureHandler`, a web-standard `Request` → `Response` host serving `POST <basePath>/<name>`. Its `cors` option is off by default, and with it off the host answers `OPTIONS` with 405 and sends no `Access-Control-*` headers. With `cors: true`, a request whose `Origin` is in `allowedOrigins` gets `Access-Control-Allow-Origin` naming it, `Access-Control-Allow-Credentials: true` and `Vary: Origin` on every answer, and an `OPTIONS` preflight for a `'web'` procedure is 204 with `Access-Control-Allow-Methods: POST` and `Access-Control-Allow-Headers: content-type`; any other origin, or none, is answered exactly as with it off, and an unknown or unexposed name is 404 on every method (issue #2739). A **Procedure** requires a description, input and output Zod schemas, an access rule and a non-empty `expose`; `run` receives a runtime-narrowed context (`db`, `session`, `storage`, `plugins`, `transaction`, nothing else) and `fail`, which constructs one of the procedure's declared `failures` to throw. `context.transaction` hands a context narrowed the same way that keeps `.forUpdate()` and `advisoryLock`; `run` opens no transaction itself. A declared failure that is the direct result of `run` or of a transaction callback is treated as thrown; one nested in what they return (an element of `Promise.all([…])`, a property of an object) is not, and the transaction commits. A declared failure answers 200 with its code, a reserved code cannot be declared, and output failing its schema is `INTERNAL` without undoing committed work. The registry is the app's own module, never the config. A host refuses an unsafe registry when it is created (`src/procedures/validate.ts`, `assertProcedureRegistry`): a schema that does not convert to JSON Schema on its own side, the open-ended shapes Zod provides (`any`, `unknown`, `z.json()`, a loose object, a `z.looseRecord`, a record of `any`/`unknown`) and `z.file()` at any depth, an output `.catchall()`, a declared failure code the stack reserves, a name matching the reserved `list_<list>_<operation>` pattern, and, when the host is given `config`, a name a custom or plugin MCP tool carries. Every host (`http.ts`, `server.ts`, `mcp/procedure-tools.ts`) runs those checks over `snapshotProcedureRegistry`'s frozen copy of the registry's own enumerable entries and serves only that copy, so an entry added later, or a non-enumerable one, is never served; `createMcpHandlers` copies each list's `mcp.customTools` and `config._pluginData.__mcpTools` at the same point, runs the tool-name checks on that copy, and lists and calls only it. A hand-written schema as open as `z.json()` is not recognised. See ADR-0086 and the "Procedure" glossary entry.
- **`@opensaas/stack-core/procedures/client`** — `createProcedureClient<typeof procedures>()`, the browser client for the HTTP host. It is importable from a `'use client'` module: `src/procedures/client.ts` imports types only, apart from `src/procedures/codes.ts` (the reserved codes and their statuses, the refusal statuses and the name and declared-code patterns, shared with the host), which imports nothing, so the registry is given as a type and no server code reaches the bundle. The returned function is `call(name, input)`, with the name, the input (`z.input` of the input schema) and the result typed per procedure; the input may be left out only when the schema accepts `undefined`, and no input is an empty body. A call never throws and resolves to `{ success: true, data }`, a pipeline failure whose `error.code` is a reserved or declared code, or a transport failure whose `error.code` is the lower-case `'transport'` with a `reason` of `'unsent'` (an input JSON cannot carry, or a name the host's name pattern refuses; nothing was sent), `'network'` (including a redirect: the request is sent with `redirect: 'error'`, so a 3xx is never followed), `'refused'` (`{ error }` under the host's own 404/405/413/415 only) or `'malformed'` (not JSON, or not a result under its status). It never retries, sends no `Authorization` header, and does not parse the data again. Declare the registry with `satisfies ProcedureRegistry<Context>`: annotating it erases the per-name types, and a registry type whose names are any string leaves no name callable. A name typed as a union of names is a compile error naming `ProcedureNameIsAUnion`; a generic wrapper takes `<N extends ProcedureNameOf<R>>(name: N, ...args: ProcedureArgsFor<R, N>)`. A cross-origin host needs `createProcedureHandler({ cors: true })` with the page's origin in `allowedOrigins`, mounted for `OPTIONS` as well as `POST`, and the client's `credentials: 'include'`. See ADR-0086.
- **`@opensaas/stack-core/internal`** — `@internal` plumbing shared between the `@opensaas/*` packages and generated `.opensaas/` code. **No semver guarantees**; application code should never import from here.

`Session` deliberately stays on the root entry point because it is the module-augmentation target (`declare module '@opensaas/stack-core'`).

## Key Files & Exports

### Config (`src/config/`)

- `types.ts` - Core type definitions (`OpenSaasConfig`, `ListConfig`, `FieldConfig`, etc.)
- `index.ts` - Builder functions (`config()`, `list()`)
- `schema.ts` - Zod schemas for validation
- `plugin-engine.ts` - Plugin dependency resolution and execution

### Fields (`src/fields/index.ts`)

Field builder functions, each returning an object with:

- `getZodSchema(fieldName, operation)` - Validation schema
- `getContractField(fieldName, listKey, config)` - the column(s), relation, or `{ kind: 'computed' }` the field contributes to the contract
- `outputType` - the TypeScript read face, when it differs from the column's codec type. Required on a virtual field and on one whose descriptor is `kind: 'columns'`, neither of which has a single column to be typed from
- `inputType` - the write face, when it differs from the read face. Never required by `opensaas generate`: on a single-column field, absence means the column's own input type. A `kind: 'columns'` field has no single column for that to name, so declare it there alongside `outputType`
- `assembleColumns(fieldName, row)` - the logical value built from a row's part columns. Required on a `kind: 'columns'` field, which otherwise has no value under its own key: `opensaas generate` and context construction both refuse it, naming the list, the field and the member. `splitColumns` is its write direction
- `getVectorColumn(fieldName)` - a stored vector column and its distance function, on a field that has one. A field that does not answer this is not searchable, which is what makes `nearest('title', …)` a refusal rather than a query the database rejects

Built-in fields:

- `text({ validation, ui, hooks })` - String field
- `integer({ validation, ui, hooks })` / `bigInt(...)` / `decimal(...)` - Numeric fields
- `checkbox({ defaultValue, ui, hooks })` - Boolean field
- `timestamp({ defaultValue, ui, hooks })` / `calendarDay(...)` - Date and date-time fields
- `password({ validation, ui, hooks })` - Hashed password (excluded from reads)
- `select({ options, validation, ui, hooks })` - Enum field
- `relationship({ ref, many, ui })` - Foreign key relationship
- `json({ validation, ui, hooks })` - JSON field for arbitrary JSON data
- `virtual({ type, hooks })` - Computed field not stored in the database

### Access Control (`src/access/`)

- `engine.ts` - `checkAccess`, `checkCreateAccess` and the access-rule evaluation the terminals call
- `field-access.ts` - Field-level rules, and the row-independent-rule classifier
- `../secured/field-visibility.ts` - The post-query phase: a read binding, raw rows and the resolved plan in, the rows a caller may see out, for every read terminal and every write return
- `rule-item.ts` - The guarded `item` a `read` rule runs on: a reach for a relation the row does not carry, enumerating such a row, or a write through it denies that rule (ADR-0082)
- `../members/list-members.ts` - `resolveListMembers`/`resolveListMember`: what every name on a list is (its List members). Each read position decides which kinds it accepts (`secured/vocabulary.ts`, `secured/select.ts`, `secured/include.ts`)
- `types.ts` - Type definitions (`AccessControl`, `OperationAccess`, `FieldAccess`, `Session`, `AccessContext`)

Access control functions receive `{ session, context, item, operation }` and return:

- `boolean` - allow or deny
- A **Where vocabulary** condition - scope access to matching rows (e.g. `{ authorId: { equals: session.userId } }`)

The access filter is not hand-merged into a caller's `where`: it rides into the query as a second, engine-owned predicate the ORM ANDs natively, and into every include refinement the same way (ADR-0039, ADR-0044). `checkAccess` and `mergeFilters` are exported from the root entry point so no other package carries a copy.

A plugin's `runtime(context, sudo)` factory receives a `sudo` helper as a plain **second argument** — `sudo(): StackContext` returns an access-bypassing (but still hook-firing) context, for reads and writes that must not depend on the caller's own list access policy (an auth plugin resolving "who is this session" independent of the User list's rules, say). It's the same escape hatch as `StackContext.sudo()`, exposed one layer lower. It is a `StackContext`, not the `AccessContext` of the first argument: `StackContext` omits `ormHandle`, so a core surface that needs the engine's own plumbing — `writePluginOwnedField`, say — takes the first argument, never this one (ADR-0068). It is deliberately **not** a method on `AccessContext` itself — a self-referential `sudo(): AccessContext` field on that shared, widely-instantiated interface broke TypeScript's structural checking of unrelated generated types in a downstream app.

### The two surfaces

`AccessContext` — what a hook, an access rule and a plugin service see — carries `ormHandle`: the engine's own ORM client, which the terminals, the Write Pipeline and the access filter issue their queries through. The engine applies the Access Filter, Field Visibility and hooks **around** it, so the handle itself enforces none of them.

`StackContext` — what a server action and a page component hold — carries `unsafe` instead: the **Unsafe surface**, the application's documented bypass. `ormHandle` is not a member of it, nor of `StackBaseContext`, the narrower shape `StackContext` extends.

The two are different things under different names, and neither is a spelling of the other. See the "ORM handle" and "Unsafe surface" glossary entries in `CONTEXT.md`.

Every query the ORM executes carries an ambient **origin** — `'engine'` or `'unsafe'` — that the executing surface enters around exactly the execution it performs, with the `await` inside, so hooks run outside it by construction. A stack-owned tripwire installed in the client's `middleware` refuses a statement carrying no origin at all, in every environment (`UnmarkedQueryError`). A client built by hand — in a test, or for a module-init-time consumer — installs `originTripwire` from `@opensaas/stack-core/origin` or it is executing statements neither surface declared. See ADR-0059.

### Session Typing (`src/access/types.ts`)

The `Session` interface can be augmented to provide type safety and autocomplete for session fields.

**Default:** Session is a permissive object: `interface Session { [key: string]: unknown }`

**Module Augmentation Pattern:**

```typescript
// types/session.d.ts (create this file in your project)
import '@opensaas/stack-core'

declare module '@opensaas/stack-core' {
  interface Session {
    userId: string
    email: string
    role: 'admin' | 'user'
    organizationId?: string
  }
}
```

**Benefits:**

- Autocomplete in access control functions
- Type safety when accessing session properties
- Single source of truth for session shape
- Works with any auth provider (Better Auth, custom, etc.)

**Usage after augmentation:**

```typescript
// Access control - fully typed
const isAdmin: AccessControl = ({ session }) => {
  return session?.role === 'admin' // ✅ 'role' is typed as 'admin' | 'user'
  //             ↑ Autocomplete shows: userId, email, role, organizationId
}

// In server actions
const context = await getContext({ userId, email, role })
context.session?.email // ✅ Typed as string
```

**For Better Auth users:** See `@opensaas/stack-auth` documentation for examples of extracting Better Auth session types.

### The Actor (`src/access/actor.ts`, ADR-0086)

`Session` declares one key itself: `actor?: Actor`. It is reserved, so an augmentation must not redeclare it.

- `createProcedureHandler` and `createServerCaller` set `{ kind: 'human', userId, via: 'web' }` from the resolved session's own `userId`, a non-empty string or a finite number carried as given, and fail the call with `INTERNAL` otherwise, reporting a message that names `authPlugin({ sessionFields })` (`createServerCaller`'s `context()` rejects with it instead). The session each hands on is a copy that keeps the resolved object's prototype.
- The in-process caller has no request of its own, so it has no cookie or `Origin` check: whatever its `getSession` resolves is the signed-in human. Cross-site protection for a server action is Next's own server-action `Origin` check and only that (widening `serverActions.allowedOrigins` widens it); a route handler calling `call` for a mutation must be non-`GET` and check the origin itself, or use `createProcedureHandler`; outside a request `getSession` must resolve `null`, since anything it resolves gets a human actor. A throw from `getSession` is `INTERNAL` and reported, as over HTTP, never a pipeline outcome. That `getSession` takes no argument is what keeps a `'use server'` export from choosing the session; it must read the request's own cookies (`headers()`), never a value an action received.
- An application keeps the generated `getContext` in one wiring module that builds `createServerCaller` and `createProcedureHandler` and exports `call` and `context()`; `examples/starter-auth/lib/server.ts` is the worked example, and its `eslint.config.js` refuses other imports of the factory and limits `'use server'` to named files. That lint is a guardrail, not a security boundary: same-process code can still reach the factory. A rule written only in a procedure is not an invariant, since the Admin UI and enabled MCP write tools change the same lists; put an invariant in list access or a `validate` hook. See `docs/content/how-to/procedures.md`.
- `createMcpHandlers` sets `{ kind: 'agent', clientId, onBehalfOf, via: 'mcp' }` from `McpSession.clientId` and `userId`, and answers `500` when either is missing or empty, logging which (`401` is for no session). `clientId` is a transport field like `scopes`: it is stripped from the context session and lives on the actor only. `mcpContextSession(mcpSession)`, exported from `@opensaas/stack-core/mcp`, is that same builder for a context built outside the handler; it throws `McpSessionError`.
- Both put the actor in place of any incoming `actor`, so one from `getSession`, a session provider or a token claim never survives. The object is frozen and is the same one in access rules, hooks and `context.transaction()`, because it rides on the session.
- **Host-owned is enforced, not a convention.** `actor.ts` records every actor it mints in a module-private `WeakMap`. `getContext` (and so `withSession`, `createTestContext`, `sudo()` and `context.transaction()`) passes its session through `sealSession`: a frozen shallow copy, prototype kept, whose `actor` survives only when it is a minted object minted for that session's own `userId` (a human's `userId` or an agent's `onBehalfOf`, compared with `===`). Anything else, a look-alike object, a copy of a minted actor, an accessor or an inherited `actor`, reads as absent. The caller's own session object is neither frozen nor changed, and a sealed session is reused as is, so the session is the same object across `sudo()` and transactions. `session` is non-writable on every context: the root, the transaction face, and each context a hook, a field rule or a `resolveOutput` receives (`bindSessionReadOnly` after each spread), so assigning `context.session` throws `TypeError`.
- A session must be plain data, or a class instance with no private (`#`) fields and no methods that write to it: the copy keeps the prototype but never runs the constructor, so a `Map`, `Date` or array session does not survive it.
- A session no host built has no actor. **Absent is never human**: a rule checks `session?.actor?.kind === 'human'` or `=== 'agent'`, never the negation.
- The constructors (`humanActor`, `agentActor`) are not exported from any entry point. Only the types (`Actor`, `HumanActor`, `AgentActor`) are, from the root. There is no system actor.

Because `Session` now has a declared property, TypeScript's weak-type check applies to it: a rule annotated with an inline all-optional session type (`{ session: { role?: string } | null }`) no longer accepts `Session`. Annotate with `Session` or `AccessControl` instead.

### Hooks (`src/hooks/`)

- `index.ts` - Hook execution logic
- Types in `config/types.ts`

Hook types:

- `resolveInput` - Transform input data
- `resolveOutput` - Transform output data
- `validate` (or `validateInput`, kept for backwards compatibility) - Custom validation
- `beforeOperation` - Side effects inside the write's transaction, before the database operation
- `afterOperation` - Side effects inside the write's transaction, after the database operation
- `beforeTransaction` / `afterTransaction` - Side effects **outside** the transaction, for work that must not hold it open

### Context (`src/context/index.ts`)

- `getContext(config, ormHandle, session, storage?, …)` - the low-level factory. An application calls the **generated** `getContext(session?)` in `.opensaas/context.ts` instead, which resolves the config, constructs the client and passes the handle in for you
- Returns a `StackContext`: `{ db, session, unsafe, storage, plugins, serverAction, sudo, withSession, transaction, _isSudo }`
- `context.transaction(fn)` - Interactive, hook-firing transaction (see below)

**`rawOpensaasContext` retries construction; it never stays poisoned.** The generated `.opensaas/context.ts` also exports `rawOpensaasContext`, for a module-init-time consumer (`@opensaas/stack-auth`'s `createAuth`) that captures the export once and holds it for the life of the process. It is not a plain `Promise` — a settled `Promise` can't be un-rejected — but a stable, `then`-able object whose underlying construction attempt is memoised only on success, exactly like the generated client singleton it wraps. A process that boots before its database is reachable sees the first `await rawOpensaasContext` reject, but the next one tries again rather than replaying that rejection forever; `getContext()` never had this problem, since it is a plain function re-invoked per call. See issue #1377.

#### The composed read

`context.db.<List>` is an opaque wrapper over the ORM's collection, keyed by the **config's own PascalCase list key** (`context.db.AuthUser`). There is no camelCase spelling anywhere on the surface and no helper that produces one.

A read is an immutable value; nothing is enforced until a terminal runs it:

- Composition: `where`, `orderBy`, `select`, `include`, `limit`, `offset`, `cursor`, `distinct`, `distinctOn`, and — on a transaction-bound builder only — `forUpdate`
- Terminals: `all()`, `first()`, `aggregate(build)`, `nearest(field, vector, options?)`
- Writes: `create({ data })`, `update({ where, data })`, `delete({ where })`
- A singleton list has `get()` instead of the composed read

**A method appears only where the engine knows how to scope it.** Omission is the signal, not an oversight: there is no `groupBy`, no `*AndCount`, no `upsert`, no bulk create/update, and no streaming terminal. A caller that must consume a large result incrementally uses `context.unsafe`.

`where` and `orderBy` take the **Where vocabulary**: `equals`, `not`, `in`, `notIn`, `lt`, `lte`, `gt`, `gte`, `contains`; `AND`/`OR`/`NOT`; and `some`/`every`/`none` on a relation of any cardinality. The engine lowers it in one place, **total or throwing** — a key or operator outside the vocabulary is refused, never dropped, so a predicate can only ever narrow. `contains` is engine-owned, escapes its wildcards, and is case-insensitive. A relation predicate carries the related list's `query` access inside the `EXISTS`, so a denied related list counts as the empty set. `orderBy` is scalar-only. See ADR-0055 and `src/secured/lower.ts`.

#### Interactive transactions (`context.transaction`)

`context.transaction(async (txContext) => { … })` runs the callback inside
**one** interactive transaction. `txContext` is a full context whose `db`
operations are access-checked and hook-firing exactly like the request context,
but persist against the transaction client — so every write in the callback is
**atomic** and a throw anywhere rolls the whole transaction back. This is the
secured alternative to the Unsafe surface's transaction, which bypasses access
control and hooks.

```typescript
await context.transaction(async (tx) => {
  const order = await tx.db.Order.create({ data: { customerId } })
  if (order === null) throw new Error('Access denied')
  await tx.db.AuditEntry.create({ data: { orderId: order.id, action: 'placed' } })
})
```

Key points:

- **It takes no options** and runs at the connection's default isolation level —
  Read Committed on PostgreSQL (ADR-0042). There is no isolation level to
  select, so asking for one is a compile error rather than a silent downgrade.
  An invariant a stricter level would have closed is expressed as a lock on the
  contended row inside the callback instead (ADR-0047).
- **The transaction holds one pooled connection for the whole callback.** Work
  reached through the transaction context runs on it; work reached through the
  OUTER context inside the callback asks the pool for a second one, and on a
  single-connection pool — the Dev database's — waits for one that will not come.
- **Driver errors are stack-owned.** A serialization failure reaches the caller
  as `SerializationFailure` and a unique violation as
  `UniqueConstraintViolation` carrying per-field messages, each with an `is*`
  predicate (`isSerializationFailure`, `isUniqueConstraintViolation`). They are
  NOT converted to a silent `null`, so the caller can write a retry loop; built-in
  retry is not provided — the caller owns it (matching Keystone 6's
  `context.transaction`). Keep the loop narrow: a broadly-catching one re-applies
  a transaction that already committed. The loop goes around the whole
  transaction: a caught failed write, or a caught throw from a nested
  `transaction()`, still rejects the owner with `TransactionRolledBackError`,
  whose `origin` says which.
- **Errors raised at `COMMIT` are normalised the same way**, at the transaction
  owner's settle and before the deferred-hook flush, so a deferred constraint
  never escapes as a raw driver error and an `afterTransaction` hook's
  `outcome.error` is the normalised one.
- **A `DatabaseError`'s message is stack-authored, never the driver's.** The
  driver's text names columns, tables and constraint names, and that message is
  what a server action hands a client; the driver's own error stays on `cause`
  for a server-side log. Per-field messages come from the **generated constraint
  map** in `.opensaas/tables.ts`, so a hand-managed constraint the generator did
  not emit gets the generic message rather than per-field ones.
- **Your error wins over the stack's.** Catching a stack error in a hook and
  rethrowing your own with `{ cause }` reaches the caller as your error — the
  normalisation stops at the first `DatabaseError` in the chain rather than
  reaching past it to re-raise the driver failure underneath.
- **The Unsafe surface is excluded**: a query issued through `context.unsafe`
  rejects with the driver's own error, consistent with its bypassing everything
  else.
- **Nested `context.db` writes join** the outer transaction: a context bound to
  an open transaction carries no transaction opener, so the Write Pipeline runs
  them against the active handle rather than opening a second one.
- If you are already inside a transaction, `fn` runs directly against it with
  identical hook/access semantics. A context that can neither open a transaction
  nor join one — assembled from a hand-built ORM double, without `getContext`'s
  `client` argument — throws `TransactionUnavailableError` rather than running
  the callback with no atomicity. See ADR-0012.
- **A transaction-boundary `afterTransaction` reports the OUTERMOST transaction,
  not its own write's return (ADR-0028).** A write nested in `context.transaction()`
  (or a hook's own `context.db` write) cannot itself observe when the enclosing
  transaction settles, so its `afterTransaction` is deferred until the owner —
  `context.transaction()`, or the Write Pipeline when it opened the transaction —
  observes the real commit/rollback. `beforeTransaction` stays eager in every
  case, so under `context.transaction()` it runs with that transaction already
  open (keep it fast; a `context.db` write from it can block on rows the
  transaction itself is writing). Status is a conjunction — `committed` iff the
  write itself succeeded AND the enclosing transaction committed, the write's
  own error always winning otherwise — and the deferred `item` is the row as
  that write persisted it, not re-read at flush (so a later same-record write in
  the same transaction leaves it stale). A rejection always means the write did
  not persist: an `afterTransaction` that throws never changes a write's or a
  transaction's result — its error goes to the config's `onAfterTransactionError`
  (default `console.error`), on the committed and rolled-back paths alike, and a
  transaction error — `SerializationFailure` among them — is what the caller
  receives (ADR-0074). A write with no transaction owner at all
  (an application managing its own transaction, or a client that cannot open
  one) still fires `afterTransaction` optimistically at write time, unchanged.
  See ADR-0028 and the hooks concept doc.

**Transaction identity.** `context.isTransactionBound` is true inside `context.transaction()` and in a write's hook context; `context.transactionId` is an opaque `TransactionId` comparable with `===`, `undefined` when unbound. A nested `transaction()` joins its enclosing transaction and reports the same id. Apps use these instead of reading `_transactionOwner`.

#### The row lock (`.forUpdate()`, ADR-0047, ADR-0062)

A capacity gate is the case a stricter isolation level used to cover. Express it
as a row lock on the contended parent, taken **before** the count — every racer
takes the same token on the same row, so the count cannot go stale under a
booking a racer that got there first has already committed.

```typescript
const result = await context.transaction(async (tx) => {
  // The lock comes BEFORE both reads below. `null` here is denied-or-gone —
  // either way there is no gate to run.
  const held = await tx.db.Slot.where({ id: { equals: slotId } })
    .forUpdate()
    .first()
  if (held === null) return { booked: false }

  // `held` is itself re-read after the lock, so its columns are current. The
  // count is a different list, so it is read in its own statement after the lock.
  const slot = await tx.db.Slot.where({ id: { equals: slotId } }).first()
  const { taken } = await tx.db.Booking.where({ slotId: { equals: slotId } }).aggregate(
    (aggregate) => ({ taken: aggregate.count() }),
  )
  if (slot === null || taken >= slot.capacity) return { booked: false }

  return { booked: true, item: await tx.db.Booking.create({ data: { slotId, holder } }) }
})
```

- **`forUpdate()` is on the transaction-bound builder and nowhere else.** A lock
  taken outside a transaction is released at the end of the statement that took
  it, so it would compile, run, return rows and guard nothing. The generated
  bundle names two faces per list (`SlotList`, `SlotTxList`) and
  `context.db.Slot.forUpdate()` is a compile error.
- **Three statements.** The scoped read runs first — operation access, the Access
  Filter and Field Visibility exactly as any read — and the engine then locks
  the identity rows it returned. The locked set is provably a subset of the
  readable set.
- **The locked rows are re-read after the lock.** The engine re-reads exactly the
  locked keys under the same predicates and Access Filter, then applies
  selection, includes and Field Visibility to that refreshed read. A row another
  transaction changed while the lock waited comes back with its current values;
  one it moved out of scope or deleted is dropped. The re-read never widens the
  locked key set. Counts and other statements still need their own read after
  the lock.
- **A terminal never returns a row it did not lock.** A row deleted between the
  two statements locks nothing: `first()` yields `null` and `all()` the
  surviving subset. `null` therefore means denied-or-vanished.
- **`first()` and `all()` carry it; `aggregate()` and `nearest()` refuse it** —
  an aggregate returns no primary keys to lock, and a ranking is not a gate.
- **`forUpdate()` only.** There is no shared-lock, no-wait or skip-locked
  variant: a skipped locked row is indistinguishable from an access-denied one,
  which would make Silent failure mean two things at once. The engine always
  orders the lock statement by primary key, so acquisition order is the same in
  every session.
- **A list whose table has no single-column primary key cannot be locked**
  (`RowLockIdentityError`), and one terminal binds at most `ROW_LOCK_MAX_KEYS`
  keys — a cost limit, `RowLockKeyLimitExceededError`, not an inability to
  scope.
- **Lock the parent before inserting a child.** A child `INSERT` holds
  `FOR KEY SHARE` on its parent, which `FOR UPDATE` conflicts with, so racers
  that insert first and lock second deadlock. A root `update`'s own lock is
  `FOR NO KEY UPDATE`, so a plain insert-then-update does not have this problem,
  but a transaction that holds it and then needs `FOR UPDATE` on the same row
  does: update then `forUpdate()`, update then delete, `forUpdate()` in the
  row's own update hook, or an update changing a column in a unique index. See
  section 14 of `specs/prisma-8/architecture-spec.md` and ADR-0078.
- **`tx.advisoryLock(key)`** takes PostgreSQL's transaction-scoped advisory lock
  for an invariant that is not a row. It sits on the transaction context rather
  than on `db`, because it locks a number and belongs to no list. The key is
  hashed with a 32-bit hash, so distinct keys can collide — a collision costs
  spurious serialisation, never a missed lock.

Contention is not observable on the default test harness: PGlite serialises
every transaction, so a suite that proves a gate admits exactly N runs behind
the `DATABASE_URL` escape (`packages/core/src/secured/capacity-gate.test.ts`).

#### A hook's context is `AccessContext`, bound to the write's own transaction

A list/field `resolveInput` / `validate` / `beforeOperation` / `afterOperation`
hook's `context` argument is `AccessContext<DB>` — the engine's own context
shape (`ormHandle`, `db`, `session`, `storage`, `plugins`), keyed to the app's
generated `DB` via `TypeInfo.db` under `list<Lists.X.TypeInfo>` so
`context.db.<misspelled list>` is a compile error and `context.db.<real list>`
is that list's own `SecuredList` (ADR-0052's amendment for #1211/#1213). It
carries no `unsafe`, and nothing that can start a transaction or change who is
asking: `sudo()`, `withSession()`, `transaction()`, `serverAction` and `unsafe`
live only on `StackContext`/`StackBaseContext` (`Context`/`BaseContext`),
which a server action or page component holds. See ADR-0050 and ADR-0052.

That `db` IS bound to the write's own transaction client, not the base one
(ADR-0010): `bindContextToTransaction` in `write-pipeline.ts` rebuilds the
delegates against `tx`, so a `context.db` write a hook performs is atomic with
the write and rolls back with it. It also carries a row-lock lane bound to
that same transaction (ADR-0047), so an in-transaction hook can take
`forUpdate()` on a root write; the lock is held through persistence. Aim it at
another row, such as a parent: on the row the update itself targets it upgrades
the root update's lock, which deadlocks against a racer that holds that row's
foreign-key lock, from inserting or repointing a child, and then waits on this
transaction. The hook has no way to avoid that alone, because it cannot make
every caller lock first (ADR-0078). The
boundary hooks run outside the transaction and still refuse it. It carries the
write's transaction owner (ADR-0028) and the hook's own resolve chain (ADR-0023), and does NOT re-execute
plugin runtimes.

Because a hook cannot reach `sudo()`, an elevated write that must be atomic with
this one is a plugin's own column write (`writePluginOwnedField`, ADR-0068) or a
`context.transaction` the _caller_ opened around the write.

- **Unaffected:** `beforeTransaction` / `afterTransaction` (list and field) keep
  the same keyed `AccessContext<DB>`, bound to the BASE client, always — see
  ADR-0028 for why boundary hooks must not run through a client that may
  already be closed by flush time.
- **A field's `resolveOutput`** takes the same keyed `AccessContext<DB>`, but
  which client it is bound to depends on how the read that triggered it arose:
  a plain top-level read resolves against the base client; a `resolveOutput`
  that runs as part of a create/update's OWN result (the write's Field
  Visibility pass) resolves against THAT write's transaction client
  (ADR-0010).

See the hooks concept doc's "In-transaction vs transaction-boundary hooks"
section.

#### Substituting a session (`context.withSession`, #980)

`context.withSession(session)` sits beside `sudo()` on the other axis:
`sudo()` keeps the session and drops access control; `withSession()` keeps
access control (and hooks) and swaps the session. It reuses the receiver's
already-resolved config, client (including a transaction client — a call
inside `context.transaction()` stays in that transaction), and storage.

Like `sudo()` (and unlike `transaction()`), plugin runtime services are
**rebuilt, not reused** — `plugin.runtime(context, sudo)` factories are
re-run so any plugin service that closes over the session (e.g. an auth
plugin's "who is this session" lookup) binds to the _new_ one rather than
staying stale. A hot loop calling `withSession()` per iteration re-runs
every plugin's `runtime()` each time; batch via a shared derived context
where the loop body doesn't need a different session per iteration.

```typescript
// An unattended dispatcher running a committed intent, or any job runner
// that is legitimately authorised but arrives without the session a list's
// validate hook wants to see in `args.context.session`.
async function dispatchJob(context: StackContext, job: { ownerSession: Session; taskId: string }) {
  const asOwner = context.withSession(job.ownerSession)
  const task = await asOwner.db.Task.update({
    where: { id: job.taskId },
    data: { status: 'done' },
  })
  if (task === null) throw new Error('Access denied')
}
```

**`withSession` grants no authority of its own.** It is not an
authorisation — the derived context can do exactly what any context built
with that session directly could do; access rules still evaluate against
the new session. The application decides who may call it.

**Orthogonal to `sudo()`.** `context.withSession(s).sudo()` and
`context.sudo().withSession(s)` are equivalent — both elevated and both
carrying `s`. `withSession` preserves the receiver's sudo state rather than
resetting it: called on an already-sudo context it stays sudo, called on a
plain context it does not grant sudo.

`withSession(null)` is a legitimate way to drop to an anonymous context.

### Contract derivation (`src/contract/`)

`deriveContract(config)` turns a config into the contract data the CLI renders
as a TypeScript **Contract module**. Core derives it; the CLI renders it; Prisma
emits `contract.json` and `contract.d.ts` from the module. No schema language is
produced at any point (ADR-0040).

The same pass produces two emitted tables the runtime reads back through the
generated context: the **declared dependency set** table (per `(list, field)`,
with each list's own system fields) and the **constraint map** (constraint name
→ field names). `deriveGeneratedTables` builds both, so the type a read is
widened by and the runtime widening itself cannot disagree.

`assertRelationGraphAgrees` closes the loop: an emitted contract whose relations
disagree with the config-derived graph fails `generate` rather than producing a
bundle that describes a different database.

### Dev database and the test harness

- `startDevDatabase({ dataDir, extensions, maxConnections })` (`@opensaas/stack-core/dev-database`) runs an in-process PGlite behind a socket on a free loopback port, with its state file under the generated bundle's directory. `opensaas dev` starts it; nothing else opens its data directory.
- `resolveDatabaseUrl()` is the one discovery rule: `DATABASE_URL` if set, else the running Dev database's state file, else a throw naming both remedies. It reports the provenance, which is what decides the single-connection pool on the dev path.
- `createTestContext(config, session)` (`@opensaas/stack-core/testing`) stands up a **real, fully secured context** over an in-process database — the same engine, tripwire and terminals as production. It is the only double the stack offers for `context.db`; there is no in-memory imitation of the surface's guarantees, and no test-only seam on the wrapper (ADR-0057). Both it and `createTestDatabase` are generic over the context returned (`createTestContext<Context>(config, session)`, naming the app's own generated `Context`), so a test's rows are the same types an application sees rather than `AccessControlledDB`'s untyped default.
- `createPlanRecorder()` gives plan-level assertions where the built query is the subject — the merged access filter, the widened selection, the origin. It observes and passes through; it never rewrites and never skips the tripwire. SQL text is never asserted.

### Utilities (`src/lib/case-utils.ts`)

Public naming helpers (exported from the root entry point):

- `getUrlKey(listKey)` - PascalCase → kebab-case (e.g., `BlogPost` → `blog-post`)
- `getListKeyFromUrl(urlKey)` - kebab-case → PascalCase (e.g., `blog-post` → `BlogPost`)

The lower-level converters (`pascalToCamel`, `pascalToKebab`, `kebabToPascal`, `kebabToCamel`) are internal plumbing on `@opensaas/stack-core/internal`. There is no PascalCase-to-camelCase list-key helper on the public surface: the secured surface's keys are the config's own spelling.

## Architecture Patterns

### Field Self-Containment

Fields are fully self-contained. No switch statements in core:

```typescript
// Field defines its own behavior
export function text(options) {
  return {
    type: 'text',
    ...options,
    getContractField: (fieldName) => ({
      kind: 'column',
      name: fieldName,
      type: { pack: 'pg', type: 'text' },
      nullable: true,
    }),
    getZodSchema: (fieldName, operation) => z.string().optional(),
  }
}

// Generator delegates to field
const descriptor = field.getContractField(fieldName, listKey, config)
```

### Access Control Execution Flow

1. A caller composes a read or calls a write on `context.db.Post`
2. The terminal resolves operation-level access → boolean or a Where vocabulary condition
3. That condition becomes a second, engine-owned predicate the ORM ANDs with the caller's own
4. An include refinement carries the related list's `query` access the same way; a relation whose own field-level `read` rule is **row-independent and denies** is left out before the query runs
5. The query executes, materialising its whole result
6. Field Visibility strips unreadable fields, computes computed fields and resolves `resolveOutput`
7. The terminal returns the result, or the empty value of its type on denial

Field Visibility is the unconditional boundary. A missed pre-query omission is a performance regression, never a leak (ADR-0044).

### Hook Execution Order (Write)

1. List `resolveInput`
2. Field `resolveInput` (e.g., hash password)
3. List `validate`
4. Field `validate`
5. Field validation (isRequired, length, min/max)
6. Field-level access control (filter writable fields)
7. Relationship resolution — the reachability query covers caller-supplied edges (hook-introduced edges are trusted; ADR-0075), then the foreign-key write
8. Field `beforeOperation`
9. List `beforeOperation`
10. **Database operation**
11. List `afterOperation`
12. Field `afterOperation`

Operation-level access is resolved first, **outside** the transaction: a denied write short-circuits to `null` before any hook fires. Every write opens a transaction, so a hook's database work rolls back with the write.

**A create-denied field's own default can opt out of step 6 (`FieldAccess.allowCreateDefault`).** Between steps 5 and 6, an omitted field with a `defaultValue` is filled in by `applyCreateDefaults` so a required-with-default field passes `isRequired` before the database's own `@default(...)` would apply (issue #615) — and by default, step 6 then denies that filled-in value exactly as it would a caller-supplied one, so a session-dependent `create` rule (allows one session, denies another) still blocks the whole create for a denied session, `defaultValue` or not. A field whose `create` deny is **unconditional** (denies every session, sudo aside — a plugin-derived column the client-facing API never accepts as input, e.g. `@opensaas/stack-auth`'s `User.emailVerified`, ADR-0073) sets `access: { create: () => false, allowCreateDefault: true }` instead: step 6 then exempts exactly the keys `applyCreateDefaults` itself filled, so the field's own default still settles for every session while an explicit attempt to write it is still refused. Off by default, so this only ever changes behaviour for a field that opts in.

### Hook Execution Order (Read)

Reads run no `afterOperation` (list or field):

1. **Database operation**
2. Field-level access control (filter readable fields)
3. Field `resolveOutput`

### Narrowing Reads (`.select()`, ADR-0041)

A read on the secured surface is narrowed with `.select(...fields)`, which the engine honours **exactly**: it widens the query by the declared dependency sets of the computed fields the read will return and by anything a row-dependent field `read` rule has to see, then strips `widened ∖ caller` as a recursive set difference at every nesting level. `.select()` replaces on call rather than accumulating, names this list's own fields only (a relation is reached with `.include()`, whose refinement carries its own `.select()`), and a computed field is selectable whether or not the columns it reads were named. Its resolution lives in `src/secured/select.ts`, and it is on the generated typed surface (`ListQuery`/`ListRefinement` in `src/types/secured-list.ts`), so a projected read's row type is the keys it named plus the list's system fields and nothing else. A key the list does not have — including the raw per-part column of a multi-column field, which never reaches a caller — is refused rather than silently dropped. `.limit(count)` bounds `.all()` on the same composed value.

A singleton's `get()` takes no projection: passing `select` there is a visible no-op that logs a one-time `console.warn` and still returns the full, access-filtered record.

A singleton's `get({ include })` takes a **boolean per relation, and nothing else**: there is one row, so a nested refinement (`where`, `take`, `select`, …) has nothing to scope. `SingletonInclude` (`src/types/secured-list.ts`) types the argument accordingly, so the common mistake — `{ posts: { take: 5 } }` — is a compile error for a typed caller; `assertBooleanInclude` in `src/context/index.ts` throws a `ValidationError` naming the offending key for one that reaches the engine untyped. Before this (issue #1371), a non-boolean value was truthy and silently included the relation whole, discarding whatever the caller wrote to bound it.

### Bare read and One hop are the ORM's (ADR-0043)

A read that names no relations returns the row's own columns plus its computed fields, and a named relation fetches that relation's own columns and stops. Both are the ORM's own behaviour for the same call rather than something this codebase adds: ADR-0024 and ADR-0026, which used to state them as stack rules, are **withdrawn**.

Reaching further means naming further — `.include('author', (author) => author.include('organization'))` — and the rule holds on **both** sides of a one-to-one with no exception (ADR-0064). Foreign-key columns are unaffected and always returned, so a relation stays reachable by id without an include.

`READ_INCLUDE_MAX_DEPTH` keeps its number as a **cost limit** on how far a caller's own tree may reach, not a security boundary: a read naming a relation at or beyond the cap throws `AccessScopeDepthExceededError`. The widening a declared dependency set performs is exempt from it (ADR-0051).

A `resolveOutput` hook that issues its own bare `context.db` read is subject to the same rule — reading `item.<relation>` inside such a hook finds nothing there unless the field declared it, or the hook's own read named it.

### A Computed Field Runs Only When It Is Going To Be Returned (ADR-0027)

A computed field — any field carrying a `resolveOutput` hook, virtual or not — is computed **if and only if the read is actually going to return it**, and its declared dependencies are fetched under exactly the same condition. A `.select()` naming three fields runs only those three fields' hooks (and widens for only their `needs`); a field it doesn't select does no work at all — neither its field-level `read` access nor its hook runs. This is **projection-aware, never access-aware**: a `.select()` is the only thing that restricts a level this way. A read that projects nothing is unaffected — every computed field on the list still computes. The rule applies at every nesting level: a refinement's own `.select()` computes only that subset there; a refinement without one still computes every computed field at that level.

**A hook's `item` is exactly its own declared dependency set plus the list's system fields** (ADR-0051) — never another computed field's resolved output, and never what the caller happened to select. It is caller-independent by construction: the same field cannot compute differently because someone else's projection widened the row. A sibling the field did not declare is absent from what the hook sees, so reaching for it finds nothing there. Recompute from the stored columns both fields declare instead.

A hookless virtual field (one with `access.read` but no `resolveOutput`) has its read access evaluated on no read at all — such a field can never produce output, so there's nothing to preserve access side effects for. See `docs/adr/0027-a-computed-field-runs-only-when-it-is-going-to-be-returned.md` and the "Computed field" glossary entry in `CONTEXT.md`.

### Contract-Driven Type Safety

The secured surface is parameterised by the emitted contract and the generated remainder, so a list's row, create input, update input and predicate types are read from the contract rather than re-derived:

```typescript
const context = await getContext()
const posts = await context.db.Post.select('id', 'title').all()
// posts[0] is exactly { id, title } plus the list's system fields
```

A `where` naming a column the list does not have, a `select` naming a relation, a `forUpdate()` outside a transaction and a `nearest()` on a list with no vector column are all compile errors.

## Integration Points

### With @opensaas/stack-ui

- UI reads config to generate the admin interface
- Field `ui` options pass through to components
- Component registry pattern for field rendering
- The admin's filter builder compiles to the Where vocabulary as pure data, so filtering always runs through the secured context

### With @opensaas/stack-auth

- Auth derives its lists from better-auth's own table definitions and adds them to the config
- Session flows through the context to access control
- The generator emits the auth lists into the contract like any other
- better-auth's own flows run on the Unsafe surface through the stack-authored Auth adapter

### With MCP (Model Context Protocol)

- Core provides an auth-agnostic MCP runtime via `@opensaas/stack-core/mcp` (`createMcpHandlers`)
- The handler derives CRUD tools per list at request time; list `mcp.customTools` and plugin-registered tools are copied when the handlers are created, and a tool added to the config afterwards is never served
- Generated write tools are opt-in per list: `create`, `update` and `delete` are listed and callable only where that list's `mcp.tools` sets them `true`. `mcp.defaultTools` keeps only `read`; `assertNoDefaultWriteTools` (`src/config/mcp-default-tools.ts`) refuses a write key there from both `config()` and `createMcpHandlers`
- Every tool goes through `context.db`, so access control, validation and hooks apply with no parallel path
- `createMcpHandlers({ procedures })` serves each procedure exposing `'mcp'` as a tool named after it (`src/mcp/procedure-tools.ts`). A call checks the token's scopes (the procedure's own `scopes`, else `mcp.scopes.write`) and then runs the shared `runProcedure` pipeline under the agent session; the tool result's text is the result envelope as JSON, the HTTP host's body, with `isError` on a failure, and `INTERNAL` is redacted and reported to `onUnexpectedProcedureError`. A procedure is listed only when the token holds its scopes and its access rule admits the session. One not exposed to `'mcp'` answers `Unknown tool`. The registry is checked at creation, and an MCP-exposed procedure's input must be an object at its top level. With `procedures`, the context type is inferred from the registry and `getContext` is `(session?: SessionOf<C>) => Promise<C>`; a context the engine did not build, or one procedures cannot run in, answers `500` on list and call. See ADR-0086
- Custom tools may declare a Zod `inputSchema` — validated on `tools/call`, converted to JSON Schema for `tools/list` — or a plain JSON Schema object
- Auth adapters (like `@opensaas/stack-auth/mcp`) provide session integration; custom session fields pass through to access control
- A session provider must return the verified OAuth client id as `McpSession.clientId`; the handler builds the session's agent Actor from it and answers `500` for a session without one (see "The Actor" above)
- A `where` argument is the Where vocabulary, the same grammar `context.db` takes

### The MCP vocabulary omits what a row-independent rule denies (ADR-0053, ADR-0037)

What MCP advertises is a **published vocabulary**, resolved per session: a field whose field-level rule is **row-independent and denies** this session is left out of it entirely, on the `fields` projection at both levels and on `create`/`update` `data`. A `create` tool whose required field is denied that way is not advertised at all, and asking for a dropped field is refused exactly as an unknown name is. `tools/list` is therefore per-session.

`src/mcp/projection.ts` does the work in two passes over that same vocabulary:

- `generateFieldsProjectionSchema` builds the JSON Schema advertised on `tools/list`. A relation whose target list denies this session's operation-level `query` access, or carries `mcp.enabled: false`, is omitted from the vocabulary rather than merely left unusable.
- `resolveFieldsProjection` validates a caller's `fields` against that vocabulary and **translates it onto the secured surface** — this list's scalars and computed fields become one `.select()` with `id` forced in, each relation becomes one `.include()` refinement carrying its own scope and per-parent paging, and a `count` becomes a `combine`. It throws `McpProjectionRefusedError` (caught in the handler and turned into an `isError` tool result, never a JSON-RPC protocol error) naming what was asked for and what is available.

A record projected down to none of its own identifying columns could not be the target of a follow-up `update`/`delete`, which is why `id` is forced into every selection this module composes rather than left to the caller.

### With Third-Party Field Packages

- Packages export field builders implementing `BaseFieldConfig` (imported from `@opensaas/stack-core/extend`)
- No changes needed to core - fields are self-contained
- A field whose column type comes from an **Extension pack** names that pack in its contract descriptor, and the package's plugin declares it through `PluginContext.addExtension`. A field naming an undeclared pack fails `generate`
- Example: `@opensaas/stack-tiptap` provides `richText()`

## Common Patterns

### Basic Config

```typescript
import { config, list } from '@opensaas/stack-core'
import { text, integer, relationship } from '@opensaas/stack-core/fields'

export default config({
  db: { provider: 'postgresql' },
  lists: {
    Post: list({
      fields: {
        title: text({ validation: { isRequired: true } }),
        views: integer({ defaultValue: 0 }),
        author: relationship({ ref: 'User.posts' }),
      },
      access: {
        operation: {
          query: () => true,
          create: ({ session }) => !!session,
          update: ({ session, item }) => session?.userId === item.authorId,
        },
      },
    }),
  },
})
```

### Silent Failures

Access-controlled operations return the empty value of the terminal's type instead of throwing:

```typescript
const post = await context.db.Post.update({ where: { id }, data })
if (post === null) {
  // Either doesn't exist OR access denied
  return { error: 'Access denied or not found' }
}
```

An included to-one the related list's `query` access scopes away is `null`, and a to-many `[]`, **by arity alone** — so every to-one read off an included row is a null check, whatever its column's nullability says (ADR-0058).

### Field-Level Hooks

```typescript
password: password({
  hooks: {
    // A field `resolveInput` gets the whole payload, not a `value` argument —
    // `value` is `resolveOutput`'s. Read the field out under `fieldKey`.
    resolveInput: async ({ resolvedData, fieldKey }) => {
      const incoming = resolvedData[fieldKey]
      if (typeof incoming === 'string') return await bcrypt.hash(incoming, 10)
      return incoming
    },
    resolveOutput: ({ value }) => {
      return new HashedPassword(value) // Wrap for security
    },
  },
})
```

### Binding a pool

The connection URL is not a config key — the runtime resolves it. `db.client` is
how a deployment binds a pool of its own, as a **lazy factory**: the config is
loaded by tooling that must never open a connection.

```typescript
import { config } from '@opensaas/stack-core'
import { Pool, neonConfig } from '@neondatabase/serverless'
import ws from 'ws'

export default config({
  db: {
    provider: 'postgresql',
    client: {
      pg: () => {
        neonConfig.webSocketConstructor = ws
        return new Pool({ connectionString: process.env.DATABASE_URL })
      },
    },
  },
  lists: {},
})
```

### Relationship Patterns

```typescript
// One-to-many
User: list({
  fields: {
    posts: relationship({ ref: 'Post.author', many: true }),
  },
})

// Many-to-one (other side)
Post: list({
  fields: {
    author: relationship({ ref: 'User.posts' }),
  },
})
```

A write names an edge with `connect` on the side that owns the foreign key:
`context.db.Post.create({ data: { title, author: { connect: { id: authorId } } } })`.
Assigning `null` to that field clears the edge. There is no nested
`create`/`update`/`delete`/`connectOrCreate`/`set`, and `connect` on a non-owning
side is a generation error (ADR-0050).

### Virtual Fields

Virtual fields are computed fields that are not stored in the database:

```typescript
// Read-only computed field
User: list({
  fields: {
    firstName: text(),
    lastName: text(),
    fullName: virtual({
      type: 'string', // the TypeScript read face
      needs: ['firstName', 'lastName'],
      hooks: {
        resolveOutput: ({ item }) => `${item.firstName} ${item.lastName}`,
      },
    }),
  },
})

// Usage
const user = await context.db.User.where({ id: { equals: id } }).first()
if (user === null) throw new Error('Access denied')
console.log(user.fullName) // "John Doe" — computed via resolveOutput whenever the read returns it
```

**Key characteristics:**

- Not stored in the database — its contract descriptor is `{ kind: 'computed' }`, so it has no column
- Computed via `resolveOutput` on every read that returns it; under a `.select()`, only when the projection names it (ADR-0027)
- Must provide `type` (a `TypeDescriptor` — a primitive string, an import string, or `{ value, from, name? }`) and a `resolveOutput` hook
- Reads only what it declares in `needs`, plus the list's system fields
- Useful for derived values, computed properties, and external API sync

### Declaring Dependencies (`needs`, ADR-0025, ADR-0051, ADR-0085)

A bare read returns a row's own columns, never its relations, and a hook sees
only what its field declared. A computed field whose `resolveOutput` reads a
sibling column or a relation off `item` would otherwise compute over nothing.
`needs` is the fix: declare the stored columns and immediate relations the hook
cannot compute without, and the read fetches exactly those — wherever that field
is computed, at the root of a read and at every nested level alike.

```typescript
Order: list({
  fields: {
    lineItems: relationship({ ref: 'LineItem.order', many: true }),
    total: virtual({
      type: 'number',
      needs: ['lineItems'], // fetched for this hook, even on a bare read
      hooks: {
        resolveOutput: ({ item }) =>
          item.lineItems.reduce((sum, li) => sum + li.price * li.quantity, 0),
      },
    }),
  },
})

// The caller never asked for lineItems, and never receives it:
const orders = await context.db.Order.all()
orders[0].total // computed correctly
orders[0].lineItems // not there — `needs` is private plumbing, not an implicit include
```

**Key characteristics:**

- Available on every field type (via `BaseFieldConfig`), not only `virtual()` — any field whose `resolveOutput` reads a column or a relation can declare it.
- The **array form** names stored columns and relations of the same list, and reaches **one hop**. The **object form** reaches any depth it spells out: `needs: { enrolment: { student: true, classTerm: ['class', 'term'] } }`. A column takes `true`; a relation takes `true` for its rows' stored columns, or an array or object for exactly what is named beneath it, plus system fields and the foreign keys of the relations named. A synthetic back-relation (`from_<List>_<field>`) is a key in either form. Never a computed field, at any depth. A declared column is on the hook's `item` whether or not the caller's projection asked for it, and a declaration **outranks a caller-facing `read` denial** on the same key — the value reaches the hook and is still stripped before the caller sees it. `needs: ['passwordHash']` is therefore a real, greppable leak channel owned by whoever writes it.
- **Never widens what the caller receives.** A declared relation or column is stripped from the result unless the caller named it too, on every read path.
- **A write returns it as `first()` does.** On a list declaring a relation, `create` and `update` read the row back on the write's own transaction, and `delete` reads it after its lock and before any hook, so the return computes over what `first()` saw. That read fetches every visible child on every write, inside the row lock, so its cost scales with the relation; a list declaring none pays nothing (ADR-0081).
- **Resolved at generation, not per read.** The set is emitted into `.opensaas/tables.ts` and the engine reads it from there; the same computation renders the per-field `needs` type in the remainder, so the type and the runtime widening cannot disagree.
- **Scoped by the Access Filter like any other relation a read asks for — never a bypass.** A dependency the session cannot query is not fetched; a declared relation reaches the hook even when the relationship field's `read` denies, at the related list's full stored width (its own field `read` rules are not applied — ADR-0051); a dependency the Access Filter scopes with a condition yields only the visible rows.
- **Session-relative, with no escape.** The field always computes, on whatever its session can see — a field declaring two dependencies and granted access to one still produces a value from that one. A total over a scoped relation is a projection of the visible rows, not a fact about the underlying row. Computing the "true" figure is not something a declared dependency can do, because that would leak the values of rows the session was denied. **A field that genuinely needs the unscoped view must issue a privileged read inside its own hook (`context.sudo()`) and explicitly own that decision.**
- **Spelled out, so no closure to refuse.** A declared branch runs no computed field, so nothing on it declares anything further and the object form cannot cycle past what it writes. The widening is exempt from the read-include depth cap. Hops are nested includes of the read, so a page never costs a query per row, and each carries its target list's `query` access. A `read` rule still sees one hop (ADR-0082). `pnpm generate` warns when an array form names a relation whose list has a computed field with relation `needs` of its own.
- **Typed as plain strings, not narrowed to this list's own relation keys** — unlike `BaseFieldConfig`'s own `TKey` (issue #1306, threaded through `hooks` so a field's `resolveOutput`/`resolveInput` sees its real value type rather than `unknown`). A `needs` entry names a _different_ field on the same list, so narrowing its type would need that field's own key threaded too, for no benefit `pnpm generate` (`validateNeedsDeclarations`) doesn't already provide by rejecting a `needs` entry that isn't a stored column or a relation of the list at that level — and a `needs` on a field with no `resolveOutput` hook — naming the field and the bad entry.
- **A hook reading an undeclared column breaks silently** unless it is typed through `Lists.<List>.TypeInfo`, where it is a compile error.

See `docs/adr/0025-a-computed-field-declares-the-relations-it-needs.md`, `docs/adr/0051-declared-dependencies-are-an-emitted-one-hop-set.md`, `docs/adr/0085-the-object-form-of-needs-reaches-any-depth.md`, and the "Declared dependency" / "Declared dependency set" / "Session-relative value" glossary entries in `CONTEXT.md`.

### A plugin extending a list's `mcp` (ADR-0103)

`extendList` merges `mcp` per key (`src/config/merge-list-mcp.ts`). A plugin fills `mcp.enabled`, `mcp.tools.*` and `mcp.scopes.*` keys the list leaves unset; restating a key at the same value is a no-op (scopes compare as sets), and a different value throws naming the plugin, the list and the key, because what a list exposes over MCP belongs to whoever set it first. `mcp.customTools` is concatenated, the list's own first, and a tool name used twice, on the list or within the extension, throws. A new `ListMcpConfig`, `McpToolsConfig` or `McpScopesConfig` key fails to compile there until it is given a merge rule.

### A plugin writing its own column (ADR-0068)

A plugin writing a field it computes and application code is denied — an
embedding, say — uses `writePluginOwnedField` from
`@opensaas/stack-core/extend`, not `sudo().db`. It resolves the field against
the config the context carries, splits the value through that field's own
`splitColumns`, and issues one id-scoped update carrying that field's columns
alone. It runs **no** hook, deliberately: it completes a write the application
already made, whose hooks have already run against the caller's real input.

Driving the same write through `sudo().db` instead re-runs the list's pipeline
over a payload naming one field, which recomputes a derived field from input
that is not there and destroys it.

## Type Safety

All types are strongly typed with TypeScript:

- Config is validated via Zod schemas
- The secured surface's types are instantiated from the emitted contract
- Access control functions are typed with proper generics
- Avoid `any` and `unknown` in external APIs (internal use only where necessary)

### Errors that reach the client

`serverAction` (including the relationship actions), `bulkAction` and MCP share `isClientSafeError` (`src/lib/client-safe-error.ts`). `ValidationError`, `DatabaseError` and the engine's own refusals reach the client verbatim; anything else is logged server-side and replaced with a generic message. A hook that wants a message shown throws `ValidationError` or calls `addValidationError`.
