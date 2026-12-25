---
'@opensaas/stack-core': minor
---

0.44 moves the stack onto Prisma 8's contract-driven ORM. PostgreSQL is the only provider. See [Upgrading from 0.43](https://stack.opensaas.au/docs/how-to/migrate#upgrading-from-043).

**Breaking: queries and the config**

- Reads are composed on `context.db.<List>`, keyed by the config's PascalCase list name, and run by a terminal: `context.db.Post.where({ published: { equals: true } }).orderBy({ title: 'asc' }).all()`. `first()`, `aggregate()` and `nearest()` are the other terminals. The Prisma-style read methods, `defineFragment`, `runQuery` and `runQueryOne` are gone.
- Writes take the row's identity and scalars: `create({ data })`, `update({ where: { id }, data })`, `delete({ where: { id } })`. An edge is written with `connect` on the field that owns the foreign key, and `null` clears it. There are no nested writes, and a write takes no `select` or `include`.
- `context.unsafe` replaces `context.prisma` for application-authored SQL. The secured surface has no SQL escape.
- `context.transaction` keeps access control and hooks, and `.forUpdate()` takes a row lock inside it. It takes no isolation option. A write that throws inside it rolls the whole transaction back, even when your code catches the error.
- `isUniqueConstraintViolation` and `isSerializationFailure` replace `uniqueConstraintOf`.
- `db.idField` picks each list's id type and defaults to `uuid7`. Many-to-many is a declared junction list.
- Removed config: `db.prismaClientConstructor`, `db.extendPrismaSchema`, `db.joinTableNaming`, `session`, `mcp.auth`, `mcp.resource`, and `'cards'` on a relationship's `ui.displayMode`.
- A custom field returns `getContractField()` and `outputType` in place of `getPrismaType()` and `getTypeScriptType()`. One that spans several columns must supply `assembleColumns()`.

**Breaking: access rules and hooks**

- A relation named in an access rule's filter also gets the related list's own `query` rule.
- A field's `read` rule denies when it reaches for a relation the read did not deliver whole, so a missing relation can no longer make a rule pass.
- An operation rule that returns `null` or `undefined` denies.
- A hook's context has no `sudo()` or `withSession()`. Use `elevate(context)`, which stays in the write's transaction.
- `context.session` is a frozen copy of the session you pass, and `session.actor` is reserved.
- `password()` fields are refused in `where` and `orderBy`.
- An array-form `needs` reaches one hop. The object form reaches any depth.
- `opensaas generate` refuses more configs, each by name: an owner relationship, a session field or a derived field with no access rule, and names or defaults the database would reject.

**Breaking: MCP and filters**

- MCP write tools are off until a list enables them in its own `mcp.tools`, and `mcp.defaultTools` takes `read` only.
- A custom `McpSessionProvider` receives the `Request` and must return the verified `clientId`.
- `parseFilterQuery`, `serializeFilterQuery` and `buildFilterWhere` work on a `FilterQuery`, whose tokens carry `values`, `negated` and `kind`.

**New: data and access**

- `ownedBy: 'author'` on a list scopes its rows to the user they belong to, and `ownRows('author')` is the same filter for a wider rule.
- A list's `create` rule receives `inputData`, and a field's `evaluateCreateWhenOmitted` runs its rule when a create leaves the field out.
- `hookContext` lets a write tell its own hooks something. `isSudo(context)`, `context.isTransactionBound` and `context.transactionId` say how a context was built.
- Per-list `db.indexes` (partial and unique included) and `db.foreignKeys`, plus `db.extensions`, `db.client` and `db.defaults.timestamp`.
- `db.foreignKeyNaming`, `db.indexNaming`, `db.idDatabaseDefault` and `db.idField: 'cuid'` adopt a Prisma 7 database without renaming its columns, indexes or ids.
- `orderBy` places empty values with `nulls`, and a singleton has `getOrThrow()`.
- Typed errors for a value a column cannot hold, a unique or foreign key violation and a serialization failure or deadlock. A blocked delete says which list still points at the row.

**New: procedures and MCP**

- Procedures (`@opensaas/stack-core/procedures`) define an application action once, with input, output, access and named failures. `createProcedureHandler` serves them over HTTP, `createProcedureClient` calls them from the browser with types, `createServerCaller` calls them from server actions, and `createMcpHandlers` serves them as tools. `accessOverrides` widens a rule for one procedure.
- `session.actor` tells a person on the web from an agent acting for one.
- The MCP handler serves protocol versions up to 2026-07-28, applies per-list `mcp.scopes`, and takes `mcp.instructions` and an `outputSchema` on a custom tool. `mcp: { defaultField: false }` keeps a large field out of default results.

**New: the admin and testing**

- `ui.listView.presets` and `ui.listView.rowActions`, `ui.itemView.fieldMode`, `ui.plural`, `ui.hideCreate`, `ui.hideDelete` and `ui.brand`.
- A `serverAction` call for `update` or `updateRelated` that sends `opened` writes nothing when the stored value has changed since, and answers with `changed`.
- The `?search=` grammar gains negation, any-of, OR groups, ranges and "is empty".
- `createTestContext` and `refusedReads` (`@opensaas/stack-core/testing`) run a fully secured context over an in-process database and find access rules that throw.
- `@opensaas/stack-core/client-safe` holds what a `'use client'` module may import.

**Prisma**

- Install `^8.0.1` of `prisma` and of every `@prisma/orm-*` package you list. Prisma refuses to run from two copies.
