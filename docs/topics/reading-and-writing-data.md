# Reading and writing data

Read this before you change `packages/core/src/secured`, `where`, `context`, `origin.ts` or `unsafe.ts`. How an app reads and writes is in `docs/content/reference/context-api.md`. The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## Reads

- Access is enforced in the Terminal operations of `context.db`, never in Prisma's middleware, which can refuse a statement but cannot answer a denial with an empty result.
- `context.db.<List>` wraps Prisma's `Collection` and never hands one out. Add a method only when the engine can scope it. A `groupBy` or an `upsert` would touch rows the session cannot see.
- A read returns exactly what `.select()` asked for. Whatever the engine added for access or computed fields is stripped, or it would show hidden columns.
- A denial returns the empty value of its Terminal: `null`, `[]` or `0`.
- A read arrives whole. Streaming would deliver rows before a later one is refused, and a `resolveOutput` that queries would deadlock the Dev database's one connection.

## Filters

- `where` and `orderBy` take the Where vocabulary only. Anything else throws, `undefined` and `sudo()` included, because a dropped condition widens the read.
- The size limits (depth, conditions, `in` values) hold on every read, include and `combine` branch, under `sudo()` too. `checkRoutes` alone is exempt: its filter is the app's own declared route, like an access filter, and no request can reach the flag that lifts them.
- `contains` is Core's own: it escapes `%`, `_` and `\`, and ignores case.
- A filter through a relation adds the related list's `query` access, so it cannot test hidden rows. `every` means "no visible row fails".
- Sorting by a to-many count is not offered, because Prisma sorts only by the list's own columns.

## Writes

- A payload holds the row's own columns and `connect`. A nested write would change another list without its access and hooks.
- `connect` works only on the field that owns the foreign key. Elsewhere it would be many writes to another list, hidden in one field.
- `connect` needs `query` access on the target and write access to the field. The raw key column gets the same check. A hidden target and a missing one give the same `null`, so nobody can probe for ids.
- Every write opens a transaction, so a throwing `afterOperation` undoes it.

## Transactions and locks

- Guard a concurrent rule with `.forUpdate()` on the parent row, then read what you compare. It holds against every writer that takes the same lock, and it waits instead of failing.
- `context.transaction` takes one option, `isolationLevel`. Omitted, it is the connection's default, and a write's own transaction always uses that. Choose `'Serializable'` when no single row can be locked, such as a rule about rows that do not exist yet, and when every writer of the rule can ask for it.
- A joined `transaction()` may ask for the open transaction's level or a weaker one. A stronger one throws `TransactionIsolationError`: joining anyway would lose the guarantee without a sign.
- The caller owns the retry. A retry reruns every hook, so a hook that calls an outside service would call it twice.
- `timeout` and `ReadUncommitted` are left out, and `db.client` does not take Prisma's `transactionOptions`: a raised default would also change every write's own transaction.
- `.forUpdate()` exists only inside a transaction. Outside one it would lock nothing and say nothing.
- A lock takes three steps: the scoped read, a lock on exactly those keys in key order, then the same read again. Key order prevents deadlocks. The second read gives current values and drops a row that left the session's access while it waited.
- There is no `SKIP LOCKED` or `NOWAIT`: a skipped row would look like a denied one.
- `advisoryLock(key)` hashes to 32 bits. Two keys can collide and wait for each other, but a lock is never missed.
- A failed read or write rolls the whole transaction back, even if the callback catches the error. Retry around the transaction, never inside it.

## Errors

- Core raises its own errors from the Terminal operations and from the commit. Test `SerializationFailure` and the unique-violation error, never a Prisma code: Prisma 8 raises none.
- A refusal of how the code called core is a `UsageError`. A plain `ValidationError` carries words written for a person, from a `validate` hook or a field's own rule, so an app can show it.
- Field names come from the generated constraint map. Never parse the driver's message for them.
- A unique violation names its field even when the other row is hidden, because the failed write already shows it. A blocked delete names the other list only to a session that may query it.
- `lib/database-errors.ts` imports nothing at runtime. The surfaces that raise its errors import it, so an import back would be a cycle.
- Recognise a driver error by `kind` alone, and check every other field where it is read. An odd field is then lost by itself, not with the whole error.

## The Unsafe surface

- SQL an app writes runs only on `context.unsafe`, so a bypass is visible in the code. It also raises the driver's own errors.
- The Engine stamp is entered around exactly one ORM call. Hooks, access rules and computed fields run outside it, or a query of theirs would pass as the engine's.
- A statement with no stamp is refused in every environment. A check that only warned in production would protect nobody.
- A lazy result runs after its scope has closed. Return it through `preserveOrigin`, or it is refused.
- Keep `runtime()` and `prepare()` off the surface: a prepared statement skips the check.
- A plugin scopes a query with the access-filter builder Core exports. A copy would miss the next access fix.
- `unsafe.orm` is a proxy that runs each call against the real object. Prisma's collections have private fields, which throw when read through a proxy.
- Treat a value as a lazy result only when it has all five of its methods. A promise has `then` as well.
- What a promise resolves to is not stamped, so a connection from `ctx.runtime.connection()` needs its own `withOrigin`.

## Getting a client

- `rawOpensaasContext` is awaited and has no synchronous form. A failed start is not remembered, so the next `await` retries.
- `context.db` and the ORM handle build a list's entry when that list is first used. Every read hook and write gets a `db` of its own, so building every list each time made a large app's reads several times slower.
- The first context on a client checks that the client has every list. Later contexts on the same client skip the check.

## Replaces

The full text of each record is in Git history:

- [ADR-0014](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0014-orm-client-access-stays-async-document-the-sync-escape-hatch.md): no synchronous client
- [ADR-0038](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0038-access-enforcement-stays-in-terminal-operations-with-the-spi-as-a-tripwire.md): where access is enforced
- [ADR-0041](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0041-the-secured-surface-is-an-opaque-wrapper-over-a-prisma-8-collection.md): the wrapper over Prisma's collection
- [ADR-0042](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0042-transactions-lose-isolation-levels-and-errors-become-stack-owned.md): no isolation levels, since reversed by #2981, and the stack's own errors
- [ADR-0046](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0046-a-secured-read-materialises-and-does-not-stream.md): reads are not streamed
- [ADR-0047](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0047-a-row-lock-is-an-engine-owned-two-statement-terminal.md): row locks
- [ADR-0050](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0050-nested-relation-input-leaves-the-secured-write-surface.md): no nested writes
- [ADR-0055](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0055-the-secured-surface-accepts-a-where-vocabulary-the-engine-lowers.md): the Where vocabulary
- [ADR-0056](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0056-app-authored-sql-lives-on-the-unsafe-surface-which-stamps-at-execution.md): SQL an app writes
- [ADR-0059](https://github.com/OpenSaasAU/stack/blob/94e9dfcede28998d4cad87e8e0e75475c6126bc6/docs/adr/0059-the-engine-stamp-is-an-ambient-origin-the-executing-surface-enters.md): how the Engine stamp is carried
- [ADR-0098](https://github.com/OpenSaasAU/stack/blob/a437825691e8c29ebab0431b87f4d901574c43c8/docs/adr/0098-core-invariants-that-look-like-accidents.md): the Unsafe surface and driver errors
