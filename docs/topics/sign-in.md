# Sign-in

Read this before you change `packages/auth`. How an app sets sign-in up is in `docs/content/how-to/authentication.md`, and every option is in `docs/content/reference/auth.md`. Who may read or change a row is in [access-rules.md](access-rules.md). The rules and what checks each one are in [rule-coverage.md](../adr/rule-coverage.md), under this page's path.

## The Auth lists

- Read types, nullability, indexes and foreign keys from better-auth's `getAuthTables`. A hand-written copy drifted from better-auth again and again, and nobody noticed.
- Plugin tables go through the same derivation as the base models. better-auth's delete-user only removes sessions and accounts, so everything else relies on the database cascade. Without a foreign key, live tokens outlast their owner.
- A reference to another model's `id` becomes a relationship. A reference to any other column stays an indexed column, because a relationship can only point at `id`. So does an `id` reference whose name does not end in `Id`, because the relationship would share its own column's name.
- A reference to a model nobody derived throws. Falling back to a plain column would lose the cascade.
- Use `db.timestamps` only when better-auth declares both `createdAt` and `updatedAt`, because it always adds both. Derive a lone one as an ordinary required column. Dropping it broke better-auth's own writes.
- Set `isNullable` from better-auth's `required`. A field builder's default can differ.
- The field order is fixed in `FIELD_ORDER`. Otherwise a better-auth upgrade reshuffles every app's committed contract.
- `RateLimit` exists when `rateLimit.storage` is `'database'`, even while the limiter is off. Following `enabled` would give two environments different schemas. Its `key` is unique because the limiter relies on the clash to settle two requests at once.
- Email is lowercased on write. better-auth looks up the lowercase form, so a mixed-case row could never sign in.

## Adopting an existing database

- List names, tables and columns come from better-auth's own `modelName` and `fields`. A second set of options would drift from them.
- The Auth identity may not be the app's `User`. Read the list key from the config, and never write into a `User` the app declared for itself.
- An app's `db.indexes` entry replaces the derived index on each column it names. Set `isIndexed: false` for a relationship, because leaving it out adds an index. A partial index replaces nothing, or email would stop being unique.
- A `fields` remap onto another field's own key is refused. better-auth would read the column as the wrong field.
- With an auth schema set, declare `public` and the app's own schemas beside it, and give every other list `public`. Prisma needs each one named.

## Credentials

- A field is a credential when reading it lets you act as someone. It is read-denied whatever the list's access says, because opening "your active sessions" must not show the session token. `sudo()` still reads it.
- `Verification.identifier` is a credential, despite its name. It holds the live password reset token.
- When you add support for a better-auth plugin, add its secrets to `CREDENTIAL_FIELDS` by hand, however they are stored. better-auth's `returned: false` flag marks harmless fields and misses real secrets.
- `credentialFields` only adds. `fieldAccess` can never set `read` on a credential, not even to `undefined`.
- Copy a `fieldAccess` rule only when it is set. The engine reads `undefined` as allowed, so spreading the object would remove a built-in deny.
- A `credentialFields` entry that names an unknown field, or a relationship, throws. It would protect nothing. One for a plugin the app does not use is ignored.
- Leave credentials out of the admin's default columns, where they would always be blank.

## Public keys

- The `jwt()` plugin's key endpoint tells shared caches to keep its answer for half an hour. Every MCP connection reads it, and each read would otherwise reach the database. No other auth answer gets the header.
- An app with `jwks.rotationInterval` gets no header. better-auth signs with a rotated key as soon as it is made, and a cached set without that key would refuse the new tokens.
- Keep the time short, and add no `stale-while-revalidate`. It is how long a key replaced by hand can fail sign-ins, or a removed one still pass.

## The Auth adapter

- better-auth reaches the database only through this adapter, on the Unsafe surface. A second client would sit outside the app's transactions and the check for unscoped queries.
- Both adapter instances take their lane from the one `AsyncLocalStorage` store. better-auth hands the outer one to `databaseHooks`, so a hook during sign-up would otherwise wait for a second connection and hang.
- Keep `transaction`. Without it, better-auth carries on with no atomicity, and a failed sign-up leaves a user with no account.
- `consumeOne` answers a row only when its own delete removed it. Prisma reads the row first and deletes second, so two requests can both find a single-use token.
- Refuse an empty `where` on any one-row operation. It would act on whichever row came first.
- Pass a search pattern as a bound parameter, never as SQL text.
- `supportsDates` stays `false`. Prisma returns timestamps as strings, and better-auth then converts them.
- Turn a `bigint` into a number only for columns better-auth declares `bigint`. An app's own value may be too large for a number.
- A column better-auth does not know, such as one from `extendUserList`, must not throw. It would stop every sign-in.
- `authPlugin({ idField })`, then the app's `db.idField`, then `uuid7` decides the id. The adapter reads what it supports from that. better-auth treats every id as a string, so an integer id is refused.
- The ORM creates each id. Leave better-auth's own generator off, or auth rows get ids in a different format from every other row.
- Refuse `advanced.database.joins`, a `generateId` function or `'serial'`, and `betterAuthOptions.database`. Each would be ignored in silence, or write ids the column cannot hold.
- It has no joins and no `createSchema`, so better-auth's own `generate` and `migrate` do not work. Errors arrive as the driver's own.

## Building the instance and the session

- `nextCookies()` is the last plugin, or a session started in a server action is lost.
- Pass the config and context through on each attempt, and forget a rejected attempt. A settled promise would turn a start that beat the database into a failure until the next restart.
- Turn session refresh off with `disableSessionRefresh`. better-auth reads `updateAge: 0` as "refresh on every request".
- Leave out a `sessionFields` entry that resolves to `undefined`. `getContext` refuses it, so every signed-in request would fail.

## Forms and rate limiting

- A form takes one server action for each step, and never a browser auth client. The app owns the actions, so its browser code never calls the auth API.
- Post sign-in, sign-up and both password reset steps with `postAuthEndpoint`. better-auth's rate limiter only runs in `auth.handler`, so `auth.api.*` is not limited.
- An email action returns an `AuthActionResult`, and the form redirects. Social sign-in leaves the app, so its action redirects to the provider and returns nothing.
- The starter ignores `DISABLE_RATE_LIMITING` in production.
- The limiter counts by client IP, and the app says which header to trust with `betterAuthOptions.advanced.ipAddress`. With the wrong one, an attacker gets a fresh count for each request.

## Tests

- `adapter-conformance.test.ts` runs better-auth's own suites, so a new required method fails a test, not a sign-in. A suite or test turned off there is covered in `adapter-behaviour.test.ts`, or the page above says it is not supported.
- `auth-lists-drift.test.ts` compares the Auth lists with `getAuthTables`. A deliberate difference goes in its list of exceptions, with the reason.
- The in-process database has one connection, so two transactions never overlap there. Test a lost race with a double.
- Break a sign-up with a CHECK constraint in the database. better-auth finds the transaction's adapter by itself, so stubbing the outer one changes nothing.

## Replaces

The full text of each record is in Git history:

- [ADR-0007](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0007-auth-plugin-mirrors-better-auth-and-adopts-existing-tables.md): following better-auth and adopting its tables
- [ADR-0020](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0020-auth-forms-submit-through-app-owned-server-actions.md): forms and rate limiting
- [ADR-0033](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0033-auth-lists-derive-from-better-auths-own-table-definitions.md): deriving the Auth lists
- [ADR-0034](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0034-plugin-tables-derive-through-the-same-registry-as-the-base-auth-models.md): plugin tables
- [ADR-0036](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0036-plugin-derived-credential-fields-ship-read-denied.md): credential fields
- [ADR-0060](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0060-better-auth-is-driven-by-a-stack-authored-auth-adapter-over-the-unsafe-surface.md): the Auth adapter
- [ADR-0099](https://github.com/OpenSaasAU/stack/blob/1fd0612abf3a9651ef5730650bdd23ef5a3b1568/docs/adr/0099-auth-derivation-fails-closed-and-the-adapter-follows-better-auths-contract.md): derivation, adapter and test details
